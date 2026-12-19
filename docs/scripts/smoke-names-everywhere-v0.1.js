#!/usr/bin/env node
// File-only smoke: names everywhere v0.1.
// One true name for the mind in use. The name survives a reload. The rooms say who is at work.
// Invariants 1 to 18. No network.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const repo = path.join(__dirname, '..', '..');
function read(rel) { return fs.readFileSync(path.join(repo, rel), 'utf8'); }
function between(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(a !== -1 && b !== -1, 'missing slice ' + start);
  return src.slice(a, b);
}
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
const index = read('index.html');
const mindSrc = read('docs/modules/fl-mind-name.js');
const routerSrc = read('docs/modules/inference-router.js');
const pickerSrc = read('docs/modules/fl-model-picker.js');
const workshop = read('docs/modules/workshop.js');
const settings = read('docs/settings-v2.html');
const gathering = read('docs/modules/fl-gathering.js');
const gatheringSpeak = read('docs/modules/gathering-speak.js');

let n = 0;
const pending = [];
function check(inv, msg, fn) {
  n += 1;
  const id = n;
  let out;
  try { out = fn(); }
  catch (err) {
    console.error('CHECK ' + id + ' inv ' + inv + ' FAIL ' + msg);
    throw err;
  }
  if (out && typeof out.then === 'function') {
    pending.push(out.then(function () {
      console.log('CHECK ' + id + ' inv ' + inv + ' PASS ' + msg);
    }, function (err) {
      console.error('CHECK ' + id + ' inv ' + inv + ' FAIL ' + msg);
      throw err;
    }));
  } else {
    console.log('CHECK ' + id + ' inv ' + inv + ' PASS ' + msg);
  }
}

function md5(buf) { return crypto.createHash('md5').update(buf).digest('hex'); }
function gitBytes(rel) { return execFileSync('git', ['show', 'HEAD:' + rel], { cwd: repo }); }

const GENERIC = ['llama', 'qwen', 'qwen-7b', 'qwen-3b', 'mixtral', 'deepseek', 'deepseek-r1-7b', 'deepseek-r1-1.5b', 'grok'];
const DOT = ' \u00B7 ';

function bareKey(text) {
  const parts = String(text).split(/[\s\u00B7,/:|()]+/);
  for (let i = 0; i < GENERIC.length; i++) {
    if (parts.indexOf(GENERIC[i]) !== -1) return GENERIC[i];
  }
  return '';
}

function matchCompound(el, sel) {
  if (!el || !el.tagName) return false;
  let s = sel.trim();
  const attrs = [];
  s = s.replace(/\[([^\]]+)\]/g, function (_, body) {
    const m = body.match(/^([^=]+)(?:=["']?([^"']*)["']?)?$/);
    if (m) attrs.push([m[1], m[2] === undefined ? null : m[2]]);
    return '';
  });
  const classes = [];
  s = s.replace(/\.([A-Za-z0-9_-]+)/g, function (_, c) { classes.push(c); return ''; });
  let id = null;
  s = s.replace(/#([A-Za-z0-9_-]+)/g, function (_, i) { id = i; return ''; });
  const tag = s.trim().toLowerCase();
  if (tag && el.tagName.toLowerCase() !== tag) return false;
  if (id && el.id !== id) return false;
  const have = String(el.className || '').split(/\s+/);
  for (let i = 0; i < classes.length; i++) if (have.indexOf(classes[i]) === -1) return false;
  for (let i = 0; i < attrs.length; i++) {
    const got = el.getAttribute(attrs[i][0]);
    if (attrs[i][1] === null) { if (got == null) return false; }
    else if (got !== attrs[i][1]) return false;
  }
  return true;
}
function matchSel(el, sel) {
  const parts = sel.trim().split(/\s+/);
  let cur = el;
  for (let i = parts.length - 1; i >= 0; i--) {
    if (!cur) return false;
    if (i === parts.length - 1) {
      if (!matchCompound(cur, parts[i])) return false;
    } else {
      let p = cur.parentNode;
      let found = false;
      while (p) {
        if (matchCompound(p, parts[i])) { found = true; cur = p; break; }
        p = p.parentNode;
      }
      if (!found) return false;
    }
  }
  return true;
}

function makeDocument() {
  function El(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.id = '';
    this.className = '';
    this.children = [];
    this.parentNode = null;
    this.attrs = {};
    this.style = {};
    this.listeners = {};
    this._html = '';
    this.textContent = '';
    const self = this;
    this.classList = {
      add: function (name) {
        const parts = String(self.className || '').split(/\s+/).filter(Boolean);
        if (parts.indexOf(name) === -1) parts.push(name);
        self.className = parts.join(' ');
      },
      remove: function (name) {
        self.className = String(self.className || '').split(/\s+/).filter(function (x) { return x && x !== name; }).join(' ');
      },
      contains: function (name) {
        return String(self.className || '').split(/\s+/).indexOf(name) !== -1;
      },
      toggle: function (name) {
        if (self.classList.contains(name)) self.classList.remove(name);
        else self.classList.add(name);
      }
    };
    this.setAttribute = function (k, v) {
      self.attrs[k] = String(v);
      if (k === 'id') self.id = String(v);
      if (k === 'class') self.className = String(v);
    };
    this.getAttribute = function (k) {
      if (k === 'id') return self.id || null;
      if (k === 'class') return self.className || null;
      return Object.prototype.hasOwnProperty.call(self.attrs, k) ? self.attrs[k] : null;
    };
    this.removeAttribute = function (k) { delete self.attrs[k]; };
    this.appendChild = function (ch) { ch.parentNode = self; self.children.push(ch); return ch; };
    this.insertBefore = function (ch, ref) {
      ch.parentNode = self;
      const i = ref ? self.children.indexOf(ref) : 0;
      if (i < 0) self.children.push(ch);
      else self.children.splice(i, 0, ch);
      return ch;
    };
    this.addEventListener = function (type, fn) {
      (self.listeners[type] = self.listeners[type] || []).push(fn);
    };
    this.closest = function (sel) {
      let node = self;
      while (node) {
        if (node.tagName && matchCompound(node, sel)) return node;
        node = node.parentNode;
      }
      return null;
    };
    this.querySelector = function (sel) {
      const all = [];
      collect(self, all);
      for (let i = 0; i < all.length; i++) if (matchSel(all[i], sel)) return all[i];
      return null;
    };
    this.querySelectorAll = function (sel) {
      const all = [];
      const out = [];
      collect(self, all);
      for (let i = 0; i < all.length; i++) if (matchSel(all[i], sel)) out.push(all[i]);
      return out;
    };
  }
  function collect(node, out) {
    const kids = node.children || [];
    for (let i = 0; i < kids.length; i++) { out.push(kids[i]); collect(kids[i], out); }
  }
  const doc = {
    readyState: 'loading',
    head: new El('head'),
    body: new El('body'),
    documentElement: new El('html'),
    addEventListener: function () {}
  };
  doc.createElement = function (tag) {
    const el = new El(tag);
    const raw = el;
    Object.defineProperty(el, 'innerHTML', {
      get: function () { return raw._html; },
      set: function (v) {
        raw._html = String(v);
        raw.children = [];
        if (String(v).indexOf('flps-inner') !== -1) {
          const span = new El('span');
          span.className = 'flps-inner';
          span.attrs.class = 'flps-inner';
          raw.appendChild(span);
        }
      }
    });
    return el;
  };
  function findId(node, id) {
    if (node.id === id) return node;
    const kids = node.children || [];
    for (let i = 0; i < kids.length; i++) {
      const hit = findId(kids[i], id);
      if (hit) return hit;
    }
    return null;
  }
  doc.getElementById = function (id) { return findId(doc.body, id) || findId(doc.head, id); };
  doc.querySelector = function (sel) { return doc.body.querySelector(sel) || doc.head.querySelector(sel); };
  doc.querySelectorAll = function (sel) { return doc.body.querySelectorAll(sel); };
  return doc;
}

function el(doc, tag, id, className) {
  const node = doc.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  return node;
}

const provStart = app.indexOf('const PROVIDERS = {');
const provEnd = app.indexOf('window.PROVIDERS = PROVIDERS;', provStart);
assert.ok(provStart !== -1 && provEnd !== -1, 'PROVIDERS block');
const provBox = {};
vm.runInNewContext(app.slice(provStart, provEnd) + '\nthis.PROVIDERS = PROVIDERS;', provBox);
const PROVIDERS = provBox.PROVIDERS;

const mem = {};
const writes = [];
const localStorage = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
  setItem: function (k, v) { writes.push(String(k)); mem[k] = String(v); },
  removeItem: function (k) { writes.push('remove:' + k); delete mem[k]; },
  clear: function () { writes.push('clear'); }
};
let ollamaHostReads = 0;
function getOllamaBaseUrl() { ollamaHostReads += 1; return 'http://127.0.0.1:11434'; }
const FLBoxPointer = { displayHost: function () { ollamaHostReads += 1; return '127.0.0.1:11434'; } };

const document = makeDocument();
const state = {
  isLocal: false, provider: '', model: '', ollamaModel: '', apiKey: '',
  meshInference: false, meshPeerId: '', meshModel: '', isStreaming: false,
  currentConversationId: 'c1', db: true
};
const sb = {
  state: state,
  PROVIDERS: PROVIDERS,
  localStorage: localStorage,
  document: document,
  getOllamaBaseUrl: getOllamaBaseUrl,
  FLBoxPointer: FLBoxPointer,
  FLActiveModel: { get: function () { return { model: 'stale-local' }; } },
  FLAutoModel: { isVision: function () { return false; } },
  FLChatActivity: { current: function () { return { phase: 'idle' }; } },
  console: console,
  setTimeout: function () {},
  clearTimeout: function () {},
  queueMicrotask: function (fn) { fn(); },
  Date: Date,
  JSON: JSON,
  Object: Object,
  Array: Array,
  String: String,
  Number: Number,
  Math: Math,
  RegExp: RegExp,
  parseInt: parseInt,
  encodeURIComponent: encodeURIComponent
};
sb.window = sb;
sb.globalThis = sb;

vm.runInNewContext(mindSrc, sb, { filename: 'fl-mind-name.js' });
vm.runInNewContext(routerSrc, sb, { filename: 'inference-router.js' });
vm.runInNewContext(pickerSrc, sb, { filename: 'fl-model-picker.js' });

function installChrome() {
  document.body.children = [];
  const label = el(document, 'span', 'msLabel', 'ms-label');
  const dot = el(document, 'span', '', 'ms-dot');
  const btn = el(document, 'button', 'modelSwitcherBtn', 'model-switcher-btn');
  btn.appendChild(label);
  btn.appendChild(dot);
  document.body.appendChild(btn);
  const statusDot = el(document, 'span', 'statusDot', 'status-dot');
  const statusText = el(document, 'span', 'statusText', '');
  const header = el(document, 'span', 'chatTitleModel', '');
  const badge = el(document, 'span', 'ollamaStatusBadge', 'ollama-status-badge');
  document.body.appendChild(statusDot);
  document.body.appendChild(statusText);
  document.body.appendChild(header);
  document.body.appendChild(badge);
  const sec = el(document, 'div', '', 'fl-accordion-section');
  sec.setAttribute('data-accordion', 'ai-provider');
  const sum = el(document, 'span', '', 'fl-accordion-summary');
  sec.appendChild(sum);
  document.body.appendChild(sec);
  const sec2 = el(document, 'div', '', 'fl-accordion-section');
  sec2.setAttribute('data-accordion', 'ollama-setup');
  const sum2 = el(document, 'span', '', 'fl-accordion-summary');
  sec2.appendChild(sum2);
  document.body.appendChild(sec2);
  const chalk = el(document, 'div', 'cvModelStatus', '');
  document.body.appendChild(chalk);
  const seats = el(document, 'div', 'rtSeats', '');
  ['Aria', 'Nova', 'Sage', 'Lyric', 'Wren'].forEach(function (name) {
    const b = el(document, 'button', '', 'rt-seat-btn');
    b.setAttribute('data-mind', name);
    if (name === 'Aria' || name === 'Nova') b.classList.add('rt-seat-active');
    seats.appendChild(b);
  });
  document.body.appendChild(seats);
  const rtLine = el(document, 'div', 'rtMindLine', 'rt-mind-line');
  document.body.appendChild(rtLine);
  const wsLine = el(document, 'p', 'wsMindLine', 'ws-mind-line');
  wsLine.setAttribute('hidden', '');
  document.body.appendChild(wsLine);
  const panel = el(document, 'div', 'tab-gathering', '');
  document.body.appendChild(panel);
}
installChrome();

const updateLabelSrc = extractBalanced(app, 'function updateLabel()');
const updateStatusSrc = extractBalanced(app, 'function updateStatus()');
const badgeSrc = extractBalanced(app, 'function owUpdateStatusBadge(connected, modelCount)');
const summarySrc = extractBalanced(app, 'function updateSummary(sectionId)');
const chalkSrc = extractBalanced(app, 'function updateChalkboardModelStatus()');
const descSrc = extractBalanced(app, 'function flDescriptorWithoutMesh()');
const provDescSrc = extractBalanced(app, 'function flProviderDescriptor()');
const chipSrc = extractBalanced(app, 'function flRenderProvenanceChip(msgDiv, prov)');
const saveSrc = extractBalanced(app, 'async function saveMessage(role, content, prov)');
const rtLineSrc = extractBalanced(app, 'function flNamesRoundTableLine()');
const rtSeatSrc = extractBalanced(app, 'function flNamesApplyRoundTableSeats()');
const rtToggleSrc = extractBalanced(app, 'function rtToggleSeat(btn)');
const wsHasSrc = extractBalanced(workshop, 'function workshopHasAI()');
const wsLineSrc = extractBalanced(workshop, 'function updateWorkshopMindLine()');
vm.runInNewContext(
  updateLabelSrc + '\n' + updateStatusSrc + '\n' + badgeSrc + '\n' + summarySrc + '\n' + chalkSrc + '\n' +
  descSrc + '\n' + provDescSrc + '\n' + chipSrc + '\n' + saveSrc + '\n' +
  rtToggleSrc + '\n' + rtLineSrc + '\n' + rtSeatSrc + '\n' + wsHasSrc + '\n' + wsLineSrc + '\n' +
  'this.ModelSwitcher = { updateLabel: updateLabel };\n' +
  'this.updateStatus = updateStatus;\nthis.owUpdateStatusBadge = owUpdateStatusBadge;\n' +
  'this.updateSummary = updateSummary;\nthis.updateChalkboardModelStatus = updateChalkboardModelStatus;\n' +
  'this.flDescriptorWithoutMesh = flDescriptorWithoutMesh;\nthis.flProviderDescriptor = flProviderDescriptor;\n' +
  'this.flRenderProvenanceChip = flRenderProvenanceChip;\nthis.saveMessage = saveMessage;\n' +
  'this.flNamesRoundTableLine = flNamesRoundTableLine;\nthis.flNamesApplyRoundTableSeats = flNamesApplyRoundTableSeats;\n' +
  'this.rtToggleSeat = rtToggleSeat;\nthis.updateWorkshopMindLine = updateWorkshopMindLine;\n' +
  'var _rtSeatsReadOnce = false;\nthis._resetSeatsFlag = function () { _rtSeatsReadOnce = false; };\n',
  sb,
  { filename: 'names-extract.js' }
);

function resetState(next) {
  const keys = Object.keys(state);
  for (let i = 0; i < keys.length; i++) delete state[keys[i]];
  const base = {
    isLocal: false, provider: '', model: '', ollamaModel: '', apiKey: '',
    meshInference: false, meshPeerId: '', meshModel: '', isStreaming: false,
    currentConversationId: 'c1', db: true
  };
  const src = next || {};
  const all = Object.keys(base);
  for (let i = 0; i < all.length; i++) state[all[i]] = Object.prototype.hasOwnProperty.call(src, all[i]) ? src[all[i]] : base[all[i]];
}

function surfaces() {
  sb.updateStatus();
  const sum = document.querySelector('.fl-accordion-section[data-accordion="ai-provider"] .fl-accordion-summary');
  sb.updateSummary('ai-provider');
  sb.updateChalkboardModelStatus();
  const desc = sb.flDescriptorWithoutMesh();
  const bar = sb.InferenceRouter.activeProvider();
  sb.InferenceRouter.setStatus(bar, null);
  const inner = document.getElementById('flProviderStatus').querySelector('.flps-inner');
  const badge = document.getElementById('ollamaStatusBadge');
  return {
    chip: document.getElementById('msLabel').textContent,
    status: document.getElementById('statusText').textContent,
    header: document.getElementById('chatTitleModel').textContent,
    summary: sum.textContent,
    chalk: document.getElementById('cvModelStatus').textContent,
    badge: badge.style.display === 'none' ? '' : badge.textContent,
    descModel: desc.model,
    descLabel: desc.label,
    bar: inner.textContent,
    now: sb.FlModelPicker.nowLine()
  };
}

function containsBoth(text, model, provider) {
  if (!text) return;
  if (model) assert.ok(String(text).indexOf(model) !== -1, 'missing model in ' + text);
  if (provider) assert.ok(String(text).indexOf(provider) !== -1, 'missing provider in ' + text);
  assert.strictEqual(bareKey(text), '', 'bare key in ' + text);
}

// 1 module shape
check(1, 'module exists, marker, no em dash, no writes', function () {
  assert.ok(fs.existsSync(path.join(repo, 'docs/modules/fl-mind-name.js')));
  assert.ok(mindSrc.indexOf('v-names-everywhere-v0.1') !== -1);
  assert.ok(mindSrc.indexOf('\u2014') === -1);
  ['localStorage.setItem', 'removeItem', 'clear', 'fetch(', 'document.createElement', 'setTimeout'].forEach(function (bad) {
    assert.ok(mindSrc.indexOf(bad) === -1, bad);
  });
  assert.ok(mindSrc.indexOf("localStorage.getItem('fl_selected_model')") !== -1);
  assert.ok(mindSrc.indexOf('localStorage.getItem(') === mindSrc.lastIndexOf('localStorage.getItem('));
});

check(1, 'script loads before inference-router in both twins', function () {
  const tag = '<script src="modules/fl-mind-name.js" defer></script><!-- v-names-everywhere-v0.1 -->';
  const routerTag = '<script src="modules/inference-router.js" defer></script>';
  assert.strictEqual(app, index);
  assert.ok(app.indexOf(tag) !== -1);
  assert.ok(app.indexOf(tag) < app.indexOf(routerTag));
});

// 2 provider words, derived from the real PROVIDERS names
check(2, 'providerLabel table from real PROVIDERS names', function () {
  const expect = {
    ollama: 'Ollama', lmstudio: 'LM Studio', openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google',
    groq: 'Groq', xai: 'xAI', together: 'Together AI', openrouter: 'OpenRouter', mistral: 'Mistral AI',
    deepseek: 'DeepSeek', huggingface: 'Hugging Face', 'custom-openai': 'Custom endpoint',
    'openai-compat-local': 'Local server', browser: 'Browser AI', mesh: 'Mesh peer'
  };
  Object.keys(expect).forEach(function (key) {
    if (PROVIDERS[key] && PROVIDERS[key].name) {
      const stripped = String(PROVIDERS[key].name).replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (key !== 'custom-openai') assert.strictEqual(stripped, expect[key], key);
    }
    assert.strictEqual(sb.FlMindName.providerLabel(key), expect[key], key);
  });
  assert.strictEqual(sb.FlMindName.providerLabel('custom'), 'Custom endpoint');
  assert.strictEqual(sb.FlMindName.providerLabel('not-a-provider'), 'not-a-provider');
  assert.strictEqual(sb.FlMindName.providerLabel(''), '');
});

check(2, 'providerLabel falls back when PROVIDERS is absent', function () {
  const bare = { window: {}, localStorage: { getItem: function () { return null; } } };
  bare.window = bare;
  vm.runInNewContext(mindSrc, bare, { filename: 'fl-mind-name-bare.js' });
  assert.strictEqual(bare.FlMindName.providerLabel('anthropic'), 'Anthropic');
  assert.strictEqual(bare.FlMindName.providerLabel('together'), 'Together AI');
});

// 3 modelLabel
check(3, 'modelLabel resolves a real id and never a generic key', function () {
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  assert.strictEqual(sb.FlMindName.modelLabel(), 'qwen2.5:3b');
  resetState({ isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test' });
  assert.strictEqual(sb.FlMindName.modelLabel(), 'gpt-4.1-mini');
  assert.notStrictEqual(sb.FlMindName.modelLabel(), 'llama');
  resetState({ isLocal: false, provider: 'openai', model: 'gpt-4.1', apiKey: 'sk-test' });
  assert.strictEqual(sb.FlMindName.modelLabel(), 'gpt-4.1');
  PROVIDERS._fixture = { name: 'Fixture', models: { other: 'real-id' } };
  resetState({ isLocal: false, provider: '_fixture', model: 'llama', apiKey: 'sk-test' });
  assert.strictEqual(sb.FlMindName.modelLabel(), '');
  resetState({ isLocal: false, provider: '_fixture', model: 'some-real-id', apiKey: 'sk-test' });
  assert.strictEqual(sb.FlMindName.modelLabel(), 'some-real-id');
  delete PROVIDERS._fixture;
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: '' });
  assert.strictEqual(sb.FlMindName.modelLabel(), 'stale-local');
  sb.FLActiveModel = { get: function () { return { model: '' }; } };
  mem.fl_selected_model = 'picked-name';
  assert.strictEqual(sb.FlMindName.modelLabel(), 'picked-name');
  assert.ok(writes.indexOf('fl_selected_model') === -1);
  delete mem.fl_selected_model;
  sb.FLActiveModel = { get: function () { return { model: 'stale-local' }; } };
});

// 4 labels
check(4, 'label joins model and provider, or the provider alone, or nothing', function () {
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  assert.strictEqual(sb.FlMindName.current().label, 'qwen2.5:3b' + DOT + 'Ollama');
  resetState({ isLocal: true, provider: 'lmstudio', ollamaModel: 'qwen3-8b' });
  const lm = sb.FlMindName.current();
  assert.strictEqual(lm.kind, 'local');
  assert.strictEqual(lm.label, 'qwen3-8b' + DOT + 'LM Studio');
  resetState({ isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test' });
  assert.strictEqual(sb.FlMindName.current().label, 'gpt-4.1-mini' + DOT + 'OpenAI');
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: '' });
  sb.FLActiveModel = { get: function () { return null; } };
  assert.strictEqual(sb.FlMindName.current().label, 'Ollama');
  resetState({ isLocal: false, provider: '', apiKey: '', ollamaModel: '', model: '' });
  const none = sb.FlMindName.current();
  assert.strictEqual(none.kind, 'none');
  assert.strictEqual(none.label, '');
  assert.strictEqual(none.provider, '');
  assert.strictEqual(none.model, '');
  sb.FLActiveModel = { get: function () { return { model: 'stale-local' }; } };
});

const fixtures = [
  { name: 'ollama', state: { isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' }, model: 'qwen2.5:3b', provider: 'Ollama', connected: true },
  { name: 'lmstudio', state: { isLocal: true, provider: 'lmstudio', ollamaModel: 'qwen3-8b' }, model: 'qwen3-8b', provider: 'LM Studio', connected: true },
  { name: 'groq', state: { isLocal: false, provider: 'groq', model: 'llama', apiKey: 'sk-test-key', ollamaModel: 'leftover-local' }, model: 'llama-3.3-70b-versatile', provider: 'Groq', connected: true },
  { name: 'openai', state: { isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test-key', ollamaModel: 'leftover-local' }, model: 'gpt-4.1-mini', provider: 'OpenAI', connected: true },
  { name: 'anthropic', state: { isLocal: false, provider: 'anthropic', model: 'llama', apiKey: 'sk-test-key', ollamaModel: 'leftover-local' }, model: 'claude-sonnet-4-20250514', provider: 'Anthropic', connected: true },
  { name: 'none', state: { isLocal: false, provider: '', apiKey: '', model: 'llama', ollamaModel: 'leftover-local' }, model: '', provider: '', connected: false }
];

check(5, 'six fixtures agree on the real model and the provider word', function () {
  fixtures.forEach(function (fx) {
    resetState(fx.state);
    sb.window.FlMindName = sb.FlMindName;
    const got = surfaces();
    const cur = sb.FlMindName.current();
    if (!fx.connected) {
      assert.strictEqual(got.chip, 'Connect AI');
      assert.strictEqual(got.status, 'Ready \u2014 point at a box below, or Settings');
      assert.strictEqual(got.header, '');
      [got.summary, got.chalk, got.bar, got.now, got.descModel, got.descLabel].forEach(function (text) {
        assert.ok(String(text).indexOf('leftover-local') === -1, fx.name + ' stale ' + text);
        assert.strictEqual(bareKey(text), '', fx.name + ' key ' + text);
      });
      return;
    }
    assert.strictEqual(cur.model, fx.model, fx.name);
    assert.strictEqual(cur.provider, fx.provider, fx.name);
    containsBoth(got.chip, fx.model, fx.provider);
    containsBoth(got.status, fx.model, fx.provider);
    containsBoth(got.header, fx.model, fx.provider);
    containsBoth(got.summary, fx.model, fx.provider);
    containsBoth(got.chalk, fx.model, fx.provider);
    containsBoth(got.descModel + ' ' + got.descLabel, fx.model, fx.provider);
    containsBoth(got.bar, fx.model, fx.provider);
    containsBoth(got.now, fx.model, fx.provider);
    if (fx.state.isLocal) containsBoth(got.badge, fx.model, fx.provider);
    assert.ok(got.chalk.indexOf('leftover-local') === -1, fx.name + ' chalk stale');
  });
});

check(6, 'LM Studio chip is not Ollama, OpenAI is not llama, badge names LM Studio', function () {
  resetState(fixtures[1].state);
  sb.updateStatus();
  assert.ok(document.getElementById('msLabel').textContent.indexOf('Ollama') === -1);
  resetState(fixtures[3].state);
  const desc = sb.flDescriptorWithoutMesh();
  const bar = sb.InferenceRouter.activeProvider();
  sb.InferenceRouter.setStatus(bar, null);
  const barText = document.getElementById('flProviderStatus').querySelector('.flps-inner').textContent;
  assert.ok(desc.model.indexOf('gpt-4.1-mini') !== -1);
  assert.ok(barText.indexOf('gpt-4.1-mini') !== -1);
  assert.strictEqual(bareKey(desc.model), '');
  assert.strictEqual(bareKey(barText), '');
  resetState({ isLocal: true, provider: 'lmstudio', ollamaModel: '' });
  sb.owUpdateStatusBadge(false, 0);
  assert.ok(document.getElementById('ollamaStatusBadge').textContent.indexOf('LM Studio not detected') !== -1);
  assert.ok(document.getElementById('ollamaStatusBadge').textContent.indexOf('Ollama') === -1);
});

check(6, 'a cloud chalkboard line does not keep a leftover local name', function () {
  resetState(fixtures[2].state);
  sb.updateChalkboardModelStatus();
  const chalk = document.getElementById('cvModelStatus').textContent;
  assert.ok(chalk.indexOf('llama-3.3-70b-versatile') !== -1);
  assert.ok(chalk.indexOf('Groq') !== -1);
  assert.ok(chalk.indexOf('leftover-local') === -1);
  assert.ok(chalk.indexOf('stale-local') === -1);
});

check(7, 'without FlMindName every consumer keeps the old text', function () {
  const saved = sb.window.FlMindName;
  sb.window.FlMindName = undefined;
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  sb.updateStatus();
  assert.strictEqual(document.getElementById('msLabel').textContent, 'Ollama');
  assert.strictEqual(document.getElementById('statusText').textContent, 'Local \u00B7 qwen2.5:3b');
  sb.updateSummary('ai-provider');
  assert.strictEqual(document.querySelector('[data-accordion="ai-provider"] .fl-accordion-summary').textContent, 'Ollama / qwen2.5:3b');
  const oldLocal = sb.flDescriptorWithoutMesh();
  assert.strictEqual(oldLocal.model, 'qwen2.5:3b');
  assert.strictEqual(oldLocal.label, 'Ollama');
  resetState({ isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test-key' });
  sb.updateStatus();
  assert.strictEqual(document.getElementById('statusText').textContent, 'Ready \u00B7 gpt-4.1-mini');
  const oldCloud = sb.flProviderDescriptor();
  assert.strictEqual(oldCloud.model, 'llama');
  sb.window.FlMindName = saved;
});

check(8, 'reply chip is the saved name, the title carries Type, and a second chip is refused', function () {
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  const msg = document.createElement('div');
  msg.className = 'chat-message';
  const prov = { provider: 'ollama', model: 'qwen2.5:3b', format: 'local', isLocal: true, latency_ms: 842, cached: false };
  sb.flRenderProvenanceChip(msg, prov);
  const chip = msg.querySelector('.fl-prov-chip');
  assert.ok(chip);
  assert.ok(chip.textContent.indexOf('qwen2.5:3b' + DOT + 'Ollama' + DOT + '842ms') !== -1, chip.textContent);
  assert.ok(chip.title.indexOf('Type:') !== -1);
  assert.ok(!chip.listeners.click);
  sb.flRenderProvenanceChip(msg, prov);
  assert.strictEqual(msg.querySelectorAll('.fl-prov-chip').length, 1);
  const cached = { provider: 'Groq', model: 'llama-3.3-70b-versatile', format: 'cloud', isLocal: false, cached: true };
  const msg2 = document.createElement('div');
  msg2.className = 'chat-message';
  sb.flRenderProvenanceChip(msg2, cached);
  assert.ok(msg2.querySelector('.fl-prov-chip').textContent.indexOf('cached') !== -1);
});

check(9, 'provenance field is additive and a user message stays without it', async function () {
  const records = [];
  sb.dbPut = function (_store, msg) { records.push(JSON.parse(JSON.stringify(msg))); return Promise.resolve(); };
  sb.dbGet = async function () { return null; };
  sb.dbGetAllByIndex = async function () { return []; };
  sb.refreshConversationList = function () {};
  sb.updateMemoryStats = function () {};
  sb.generateMemorySummary = function () {};
  sb.STORE_MESSAGES = 'messages';
  sb.STORE_CONVERSATIONS = 'conversations';
  const junk = { provider: 'ollama', model: 'qwen2.5:3b', format: 'local', isLocal: true, latency_ms: 10, cached: false, timestamp: 't', prompt: 'secret', response: 'no', key: 'sk' };
  await sb.saveMessage('assistant', 'hello', junk);
  await sb.saveMessage('assistant', 'plain');
  await sb.saveMessage('user', 'question', junk);
  assert.deepStrictEqual(Object.keys(records[0].prov).sort(), ['cached', 'format', 'isLocal', 'latency_ms', 'model', 'provider', 'timestamp']);
  assert.ok(!records[0].prov.prompt && !records[0].prov.key);
  assert.deepStrictEqual(Object.keys(records[1]).sort(), ['content', 'conversationId', 'role', 'timestamp']);
  assert.ok(!records[2].prov);
  const store = between(app, 'if (!db.objectStoreNames.contains(STORE_MESSAGES))', 'if (!db.objectStoreNames.contains(STORE_META))');
  assert.ok(store.indexOf("createIndex('conversationId'") !== -1);
  assert.ok(store.indexOf('provenance') === -1);
});

check(9, 'restore loop draws one chip and does not invent a stamp', function () {
  const loopAt = app.indexOf('window.__flChatReplay = true;');
  const loop = app.slice(loopAt, app.indexOf('finally { window.__flChatReplay = false; }', loopAt) + 'finally { window.__flChatReplay = false; }'.length);
  const box = Object.create(sb);
  box.window = sb;
  const drawn = [];
  box.addChatMessage = function () {
    assert.strictEqual(box.__flChatReplay, true);
    const div = document.createElement('div');
    div.className = 'chat-message';
    const span = document.createElement('span');
    span.closest = function () { return div; };
    drawn.push(div);
    return span;
  };
  box.flRenderProvenanceChip = sb.flRenderProvenanceChip;
  box.messages = [
    { role: 'assistant', content: 'named', prov: { provider: 'ollama', model: 'qwen2.5:3b', format: 'local', isLocal: true, latency_ms: 5 } },
    { role: 'assistant', content: 'old' },
    { role: 'user', content: 'hi', prov: { provider: 'ollama', model: 'should-not-chip' } }
  ];
  vm.runInNewContext(loop, box, { filename: 'restore-loop.js' });
  assert.strictEqual(box.__flChatReplay, false);
  assert.strictEqual(drawn.length, 3);
  assert.strictEqual(drawn[0].querySelectorAll('.fl-prov-chip').length, 1);
  assert.ok(drawn[0].querySelector('.fl-prov-chip').textContent.indexOf('qwen2.5:3b' + DOT + 'Ollama') !== -1);
  resetState({ isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test-key' });
  assert.ok(drawn[0].querySelector('.fl-prov-chip').textContent.indexOf('Ollama') !== -1);
  assert.ok(drawn[0].querySelector('.fl-prov-chip').textContent.indexOf('OpenAI') === -1);
  assert.strictEqual(drawn[1].querySelectorAll('.fl-prov-chip').length, 0);
  assert.strictEqual(drawn[2].querySelectorAll('.fl-prov-chip').length, 0);
  assert.ok(app.indexOf('function importMemory') !== -1);
  assert.ok(app.indexOf('addChatMessage(msg.role, msg.content, true)') !== -1);
});

check(10, 'the diff adds no storage write and no new key', function () {
  const diff = execFileSync('git', ['diff', '-U0', '--', 'docs/app.html', 'index.html', 'docs/modules', 'docs/settings-v2.html', 'sw.js', 'docs/sw.js'], { cwd: repo, encoding: 'utf8' });
  const added = diff.split('\n').filter(function (line) { return line.startsWith('+') && !line.startsWith('+++'); });
  added.forEach(function (line) {
    var trimmed = line.replace(/^\+/, '').trim();
    // before (630b145a): assert.ok(line.indexOf('localStorage.setItem(') === -1, line);
    // A before comment quotes an old write. The guarded fl_provider line is that same write, now skipped for a saved non-Ollama mind.
    // The reload fix uses that same guard on the existing host and port writes. No new key.
    if (trimmed.indexOf('//') === 0 || trimmed.indexOf('<!--') === 0) return;
    if (trimmed.indexOf('flSavedMindIsNotOllama') !== -1 && trimmed.indexOf("setItem('fl_provider', 'ollama')") !== -1) return;
    if (trimmed.indexOf('flSavedMindIsNotOllama') !== -1 && (trimmed.indexOf("setItem('fl_ollamaHost'") !== -1 || trimmed.indexOf("setItem('fl_bridgePort'") !== -1)) return;
    assert.ok(line.indexOf('localStorage.setItem(') === -1, line);
    assert.ok(line.indexOf('localStorage.removeItem(') === -1, line);
    assert.ok(line.indexOf('localStorage.clear(') === -1, line);
    assert.ok(line.indexOf('fl_active_model') === -1, line);
    assert.ok(line.indexOf('fl_mindName') === -1, line);
    assert.ok(!/fl_clay/.test(line), line);
    assert.ok(line.indexOf('fl_ws') === -1, line);
  });
  const appAdded = added.filter(function (line) { return line.indexOf('fl_roundtable_seats') !== -1 && line.indexOf('setItem') !== -1; });
  assert.strictEqual(appAdded.length, 0);
  const mind = added.join('\n');
  assert.ok(mind.indexOf("getItem('fl_selected_model')") !== -1 || mindSrc.indexOf("getItem('fl_selected_model')") !== -1);
});

check(11, 'syncName repaints a changed mind once, and a degraded mark for the same key stays', function () {
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  let calls = 0;
  const orig = sb.InferenceRouter.setStatus;
  sb.InferenceRouter.setStatus = function (p, l, o) { calls += 1; return orig.call(sb.InferenceRouter, p, l, o); };
  sb.InferenceRouter.syncName();
  assert.strictEqual(calls, 1);
  const first = document.getElementById('flProviderStatus').querySelector('.flps-inner').textContent;
  assert.ok(first.indexOf('qwen2.5:3b') !== -1 && first.indexOf('Ollama') !== -1, first);
  sb.InferenceRouter.syncName();
  assert.strictEqual(calls, 1);
  resetState({ isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test-key' });
  sb.InferenceRouter.syncName();
  assert.strictEqual(calls, 2);
  const second = document.getElementById('flProviderStatus').querySelector('.flps-inner').textContent;
  assert.ok(second.indexOf('gpt-4.1-mini') !== -1 && second.indexOf('OpenAI') !== -1, second);
  sb.InferenceRouter.syncName();
  assert.strictEqual(calls, 2);
  const p = sb.InferenceRouter.activeProvider();
  sb.InferenceRouter.observe(p, null, false);
  const degraded = document.getElementById('flProviderStatus').className;
  assert.ok(degraded.indexOf('flps-degraded') !== -1, degraded);
  const afterFail = calls;
  sb.InferenceRouter.syncName();
  assert.strictEqual(calls, afterFail);
  assert.ok(document.getElementById('flProviderStatus').className.indexOf('flps-degraded') !== -1);
  sb.InferenceRouter.setStatus = orig;
});

check(11, 'activeProvider keeps key, type, isLocal, and the LM Studio host', function () {
  mem.fl_lmstudioHost = 'http://127.0.0.1:1234/';
  ollamaHostReads = 0;
  resetState({ isLocal: true, provider: 'lmstudio', ollamaModel: 'qwen3-8b' });
  const lm = sb.InferenceRouter.activeProvider();
  assert.strictEqual(lm.key, 'local:lmstudio');
  assert.strictEqual(lm.type, 'local');
  assert.strictEqual(lm.isLocal, true);
  assert.strictEqual(lm.host, '127.0.0.1:1234');
  assert.strictEqual(ollamaHostReads, 0);
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  const ol = sb.InferenceRouter.activeProvider();
  assert.strictEqual(ol.key, 'local:ollama');
  assert.strictEqual(ol.type, 'local');
  assert.strictEqual(ol.isLocal, true);
  assert.strictEqual(ol.host, '127.0.0.1:11434');
  resetState({ isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test-key' });
  const cloud = sb.InferenceRouter.activeProvider();
  assert.strictEqual(cloud.key, 'cloud:openai');
  assert.strictEqual(cloud.type, 'cloud');
  assert.strictEqual(cloud.isLocal, false);
  assert.ok(!cloud.host);
  delete mem.fl_lmstudioHost;
});

check(11, 'a bar that still says No AI is repainted when a mind is connected', function () {
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  sb.InferenceRouter.setStatus({ key: 'none', label: 'No AI', type: 'none', isLocal: false, model: '' }, null);
  const inner = document.getElementById('flProviderStatus').querySelector('.flps-inner');
  assert.ok(inner.textContent.indexOf('No AI') !== -1);
  sb.InferenceRouter.syncName();
  assert.ok(inner.textContent.indexOf('qwen2.5:3b') !== -1, inner.textContent);
  assert.ok(inner.textContent.indexOf('No AI') === -1);
});

check(12, 'Workshop line names the mind and opens the sheet', function () {
  assert.ok(workshop.indexOf('id="wsMindLine"') !== -1);
  assert.ok(workshop.indexOf('.ws-mind-line') !== -1);
  const opens = [];
  sb.FlModelPicker.open = function (arg) { opens.push(arg); };
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  const line = document.getElementById('wsMindLine');
  sb.updateWorkshopMindLine();
  assert.ok(line.textContent.indexOf('Building with qwen2.5:3b' + DOT + 'Ollama. Tap to change.') !== -1, line.textContent);
  assert.strictEqual(line.getAttribute('hidden'), null);
  line.listeners.click[0]({ type: 'click' });
  line.listeners.keydown[0]({ type: 'keydown', key: 'Enter', preventDefault: function () {} });
  line.listeners.keydown[0]({ type: 'keydown', key: ' ', preventDefault: function () {} });
  assert.strictEqual(opens.length, 3);
  assert.strictEqual(opens[0].from, 'workshop');
  const before = writes.length;
  sb.updateWorkshopMindLine();
  assert.strictEqual(writes.length, before);
  resetState({ isLocal: false, provider: '', apiKey: '' });
  sb.updateWorkshopMindLine();
  assert.ok(line.getAttribute('hidden') !== null || line.attrs.hidden !== undefined);
  const savedPicker = sb.FlModelPicker;
  sb.FlModelPicker = undefined;
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  const line2 = document.getElementById('wsMindLine');
  delete line2.attrs['data-bound'];
  // already bound; remove tabindex path is only when not yet hidden
  sb.window.FlModelPicker = undefined;
  line2.listeners = {};
  delete line2.attrs['data-bound'];
  sb.updateWorkshopMindLine();
  assert.strictEqual(line2.getAttribute('tabindex'), null);
  sb.FlModelPicker = savedPicker;
  sb.window.FlModelPicker = savedPicker;
});

check(13, 'Round Table line opens the sheet and seats are read once', function () {
  assert.ok(app.indexOf('id="rtMindLine"') !== -1);
  assert.ok(app.indexOf('id="rtMindLine"') > app.indexOf('id="rtSeats"'));
  const opens = [];
  sb.FlModelPicker.open = function (arg) { opens.push(arg); };
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  const line = document.getElementById('rtMindLine');
  line.listeners = {};
  delete line.attrs['data-bound'];
  sb.flNamesRoundTableLine();
  assert.ok(line.textContent.indexOf('All voices are qwen2.5:3b' + DOT + 'Ollama. Tap to change.') !== -1, line.textContent);
  line.listeners.click[0]({ type: 'click' });
  line.listeners.keydown[0]({ type: 'keydown', key: 'Enter', preventDefault: function () {} });
  line.listeners.keydown[0]({ type: 'keydown', key: ' ', preventDefault: function () {} });
  assert.strictEqual(opens.length, 3);
  assert.strictEqual(opens[0].from, 'roundtable');
  function activeNames() {
    return document.querySelectorAll('#rtSeats .rt-seat-btn').filter(function (b) { return b.classList.contains('rt-seat-active'); }).map(function (b) { return b.getAttribute('data-mind'); });
  }
  mem.fl_roundtable_seats = JSON.stringify(['Sage', 'Lyric', 'Wren']);
  const before = writes.slice();
  sb._resetSeatsFlag();
  sb.flNamesApplyRoundTableSeats();
  assert.deepStrictEqual(activeNames().sort(), ['Lyric', 'Sage', 'Wren']);
  sb.rtToggleSeat(document.querySelectorAll('#rtSeats .rt-seat-btn')[0]);
  assert.deepStrictEqual(writes, before);
  installChrome();
  sb._resetSeatsFlag();
  mem.fl_roundtable_seats = JSON.stringify(['Sage']);
  sb.flNamesApplyRoundTableSeats();
  assert.deepStrictEqual(activeNames().sort(), ['Aria', 'Nova']);
  installChrome();
  sb._resetSeatsFlag();
  mem.fl_roundtable_seats = '{';
  sb.flNamesApplyRoundTableSeats();
  assert.deepStrictEqual(activeNames().sort(), ['Aria', 'Nova']);
  installChrome();
  sb._resetSeatsFlag();
  mem.fl_roundtable_seats = '[]';
  sb.flNamesApplyRoundTableSeats();
  assert.deepStrictEqual(activeNames().sort(), ['Aria', 'Nova']);
  installChrome();
  sb._resetSeatsFlag();
  mem.fl_roundtable_seats = JSON.stringify(['Nope', 'Sage', 'Lyric']);
  sb.flNamesApplyRoundTableSeats();
  assert.deepStrictEqual(activeNames().sort(), ['Lyric', 'Sage']);
  delete mem.fl_roundtable_seats;
  assert.ok(app.indexOf("Select at least 2 minds.") !== -1);
});

check(14, 'Gathering words are set from the page, and the twin files are untouched', function () {
  assert.strictEqual(md5(fs.readFileSync(path.join(repo, 'docs/modules/fl-gathering.js'))), md5(gitBytes('docs/modules/fl-gathering.js')));
  assert.strictEqual(md5(fs.readFileSync(path.join(repo, 'docs/modules/gathering-speak.js'))), md5(gitBytes('docs/modules/gathering-speak.js')));
  assert.ok(gatheringSpeak.indexOf('num_predict: 24') !== -1);
  const mount = between(app, 'id="tab-gathering"', 'id="tab-lighthouse"');
  assert.ok(mount.indexOf("FLGathering.WORDS.find = 'Find local minds (Ollama)'") !== -1);
  assert.ok(mount.indexOf('No Ollama mind answered') !== -1);
  assert.ok(mount.indexOf('Tap Find local minds (Ollama) first.') !== -1);
  assert.ok(mount.indexOf('Tap the mind button in Chat') !== -1);
  assert.ok(mount.indexOf('FLGathering.WORDS.find') < mount.indexOf('FLGathering.mount'));
  assert.ok(mount.indexOf('if (window.FLGathering && FLGathering.WORDS)') !== -1);
  const wordsBox = { window: {}, FLGathering: { WORDS: { find: 'old', foundNone: 'old', localEmpty: 'old', cloudEmpty: 'old' }, mount: function () { wordsBox.mounted = true; } } };
  wordsBox.window.FLGathering = wordsBox.FLGathering;
  const assign = extractBalanced(mount, 'if (window.FLGathering && FLGathering.WORDS)');
  vm.runInNewContext(assign, wordsBox);
  assert.strictEqual(wordsBox.FLGathering.WORDS.find, 'Find local minds (Ollama)');
  const absent = { window: {} };
  vm.runInNewContext('var ran = false;\n' + assign, absent);
  assert.ok(!absent.FLGathering);
});

check(14, 'Your Chat mind line tells the truth about who can sit', function () {
  const fnAt = app.indexOf('window.flNamesGatheringLine = flNamesGatheringLine = function');
  const fn = extractBalanced(app.slice(fnAt), 'function');
  const box = Object.create(sb);
  box.window = sb;
  vm.runInNewContext('flNamesGatheringLine = ' + fn + '\nthis.flNamesGatheringLine = flNamesGatheringLine;', box);
  function paint(next) {
    resetState(next);
    const panel = document.getElementById('tab-gathering');
    panel.children = [];
    box.flNamesGatheringLine();
    return document.getElementById('flGatheringMindLine').textContent;
  }
  const lm = paint({ isLocal: true, provider: 'lmstudio', ollamaModel: 'qwen3-8b' });
  assert.ok(lm.indexOf('Your Chat mind: qwen3-8b' + DOT + 'LM Studio.') !== -1, lm);
  assert.ok(lm.indexOf('cannot sit here yet') !== -1, lm);
  const ol = paint({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  assert.ok(ol.indexOf('cannot sit here yet') === -1, ol);
  const cloud = paint({ isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test-key' });
  assert.ok(cloud.indexOf('gpt-4.1-mini') !== -1 && cloud.indexOf('cannot sit here yet') === -1, cloud);
  const line = document.getElementById('flGatheringMindLine');
  const opens = [];
  sb.FlModelPicker.open = function (arg) { opens.push(arg); };
  line.listeners.click[0]();
  line.listeners.keydown[0]({ key: 'Enter', preventDefault: function () {} });
  assert.strictEqual(opens[0].from, 'gathering');
});

check(15, 'settings page names a home mind and never prints a generic cloud key', function () {
  const fn = extractBalanced(settings, 'text: function () {\n      // before (68c4ccda): The one new key is fl_roundtable_seats');
  function row(map) {
    const box = { lsGet: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; } };
    vm.runInNewContext('this.text = ' + fn.replace(/^text:\s*/, ''), box);
    return box.text();
  }
  assert.strictEqual(row({ fl_provider: 'ollama', fl_isLocal: 'true', fl_ollamaModel: 'qwen2.5:3b' }), 'qwen2.5:3b' + DOT + 'Ollama' + DOT + 'at home on this computer');
  const lm = row({ fl_provider: 'lmstudio', fl_isLocal: 'true', fl_ollamaModel: 'qwen3-8b' });
  assert.ok(lm.indexOf(DOT + 'LM Studio') !== -1, lm);
  const cloud = row({ fl_provider: 'openai', fl_isLocal: 'false', fl_model: 'llama' });
  assert.ok(cloud.indexOf('OpenAI') !== -1, cloud);
  assert.ok(cloud.indexOf('model chosen in Chat') !== -1, cloud);
  assert.strictEqual(bareKey(cloud), '');
  assert.ok(settings.indexOf("keys: ['fl_provider', 'fl_isLocal', 'fl_ollamaModel', 'fl_model']") !== -1);
  assert.ok(settings.indexOf('The Round Table reads it when it opens.') !== -1);
  const table = between(settings, 'var provWords = {', '};');
  const pairs = {};
  table.replace(/['"]?([A-Za-z0-9-]+)['"]?\s*:\s*'([^']+)'/g, function (_, k, v) { pairs[k] = v; return _; });
  ['ollama', 'lmstudio', 'openai', 'anthropic', 'google', 'groq', 'xai', 'together', 'openrouter', 'mistral', 'deepseek', 'huggingface', 'custom-openai', 'openai-compat-local', 'browser', 'mesh'].forEach(function (key) {
    assert.strictEqual(pairs[key], sb.FlMindName.providerLabel(key), key);
  });
  const setItems = settings.split('localStorage.setItem(').length - 1;
  assert.strictEqual(setItems, 1);
});

check(16, 'the picker label map is the same eight targets', function () {
  const labels = between(pickerSrc, 'var LABELS = [', '];');
  ['#chatTitleModel', '#statusText', '#ollamaStatusBadge', '#flProviderStatus .flps-inner', '#settingsStatusText', 'ai-provider', 'ollama-setup', '#cvModelStatus'].forEach(function (id) {
    assert.ok(labels.indexOf(id) !== -1, id);
  });
});

check(17, 'AUTONOMY.md is untouched and the diff names no autonomy file', function () {
  const auto = fs.readFileSync(path.join(repo, 'docs/library/AUTONOMY.md'));
  assert.strictEqual(md5(auto), '09a4f1a286226e37089a93df42df0106');
  const names = execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: repo, encoding: 'utf8' });
  assert.ok(!/AUTONOMY\.md|SOPHIA\.md|quiet-room|sophia|quiet-voices|bump-version\.sh/.test(names), names);
  const diff = execFileSync('git', ['diff', '-U0', 'HEAD'], { cwd: repo, encoding: 'utf8' });
  const added = diff.split('\n').filter(function (line) { return line.startsWith('+') && !line.startsWith('+++'); }).join('\n');
  ['fl_autonomousMode', 'fl_autoModeAllowedProviders', 'fl_autoApproveTimeout', 'fl_trainer_auto', 'fl_chatBuildTrust', 'fl_autonomous_user_paused', 'fl_learn_paused', 'fl_make_consent_v1', 'fl_mind_make_rest', 'fl_mind_image_rest', 'fl_autonomous_'].forEach(function (key) {
    assert.ok(added.indexOf(key) === -1, key);
  });
});

// before (630b145a): check(18, 'every removed line is kept in a before (68c4ccda) comment', function () {
// before (f99ea3db): check(18, 'every removed line is kept in a before comment or still in the file', function () {
check(18, 'every removed line is kept in a before comment, unless that line still exists as live code', function () {
  const diff = execFileSync('git', ['diff', '-U0', '--', 'docs/app.html', 'index.html', 'docs/modules/fl-model-picker.js', 'docs/modules/inference-router.js', 'docs/modules/workshop.js', 'docs/settings-v2.html'], { cwd: repo, encoding: 'utf8' });
  let file = '';
  const bag = {};
  diff.split('\n').forEach(function (line) {
    if (line.startsWith('diff --git')) {
      const m = /b\/(.+)$/.exec(line);
      file = m ? m[1] : '';
      bag[file] = bag[file] || { minus: [], before: [] };
    } else if (file && line.startsWith('-') && !line.startsWith('---')) bag[file].minus.push(line.slice(1).trim());
    // before (630b145a): else if (file && line.startsWith('+') && !line.startsWith('+++') && line.indexOf('before (68c4ccda)') !== -1) bag[file].before.push(line.slice(1));
    // before (f99ea3db): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1)) bag[file].before.push(line.slice(1));
    // before (a306adaa): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1)) bag[file].before.push(line.slice(1));
    // before (2bf91297): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1 || line.indexOf('before (a306adaa)') !== -1)) bag[file].before.push(line.slice(1));
    // before (d4e28ded): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1 || line.indexOf('before (a306adaa)') !== -1 || line.indexOf('before (2bf91297)') !== -1)) bag[file].before.push(line.slice(1));
    // before (eaddc2b7): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1 || line.indexOf('before (a306adaa)') !== -1 || line.indexOf('before (2bf91297)') !== -1 || line.indexOf('before (d4e28ded)') !== -1)) bag[file].before.push(line.slice(1));
    // before (00820b30): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1 || line.indexOf('before (a306adaa)') !== -1 || line.indexOf('before (2bf91297)') !== -1 || line.indexOf('before (d4e28ded)') !== -1 || line.indexOf('before (eaddc2b7)') !== -1)) bag[file].before.push(line.slice(1));
    // before (1fd86943): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1 || line.indexOf('before (a306adaa)') !== -1 || line.indexOf('before (2bf91297)') !== -1 || line.indexOf('before (d4e28ded)') !== -1 || line.indexOf('before (eaddc2b7)') !== -1 || line.indexOf('before (00820b30)') !== -1)) bag[file].before.push(line.slice(1));
    // before (047904ac): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1 || line.indexOf('before (a306adaa)') !== -1 || line.indexOf('before (2bf91297)') !== -1 || line.indexOf('before (d4e28ded)') !== -1 || line.indexOf('before (eaddc2b7)') !== -1 || line.indexOf('before (00820b30)') !== -1 || line.indexOf('before (1fd86943)') !== -1)) bag[file].before.push(line.slice(1));
    // before (95a12517): else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1 || line.indexOf('before (a306adaa)') !== -1 || line.indexOf('before (2bf91297)') !== -1 || line.indexOf('before (d4e28ded)') !== -1 || line.indexOf('before (eaddc2b7)') !== -1 || line.indexOf('before (00820b30)') !== -1 || line.indexOf('before (1fd86943)') !== -1 || line.indexOf('before (047904ac)') !== -1)) bag[file].before.push(line.slice(1));
    else if (file && line.startsWith('+') && !line.startsWith('+++') && (line.indexOf('before (68c4ccda)') !== -1 || line.indexOf('before (630b145a)') !== -1 || line.indexOf('before (f99ea3db)') !== -1 || line.indexOf('before (a306adaa)') !== -1 || line.indexOf('before (2bf91297)') !== -1 || line.indexOf('before (d4e28ded)') !== -1 || line.indexOf('before (eaddc2b7)') !== -1 || line.indexOf('before (00820b30)') !== -1 || line.indexOf('before (1fd86943)') !== -1 || line.indexOf('before (047904ac)') !== -1 || line.indexOf('before (95a12517)') !== -1)) bag[file].before.push(line.slice(1));
  });
  Object.keys(bag).forEach(function (f) {
    const blob = bag[f].before.join('\n');
    const src = fs.readFileSync(path.join(repo, f), 'utf8');
    const live = src.split('\n').filter(function (row) {
      return row.indexOf('before (') === -1;
    }).join('\n');
    bag[f].minus.forEach(function (text) {
      if (!text) return;
      if (blob.indexOf(text) !== -1) return;
      assert.ok(live.indexOf(text) !== -1, f + ' missing before for: ' + text);
    });
  });
});

check(3, 'describe names the saved reply, not the mind connected now', function () {
  resetState({ isLocal: false, provider: 'openai', model: 'llama', apiKey: 'sk-test-key' });
  assert.strictEqual(sb.FlMindName.describe({ provider: 'ollama', model: 'qwen2.5:3b' }), 'qwen2.5:3b' + DOT + 'Ollama');
  assert.strictEqual(sb.FlMindName.describe({ provider: 'Claude', model: 'old' }), 'old' + DOT + 'Claude');
  assert.strictEqual(sb.FlMindName.describe(null), '');
});

check(9, 'the four assistant saves pass the stamp, and a mesh save without a stamp stays without one', function () {
  assert.ok(app.indexOf("saveMessage('assistant', browserResp, _flProvB)") !== -1);
  assert.ok(app.indexOf("saveMessage('assistant', oaiResp, _flProvO)") !== -1);
  assert.ok(app.indexOf("saveMessage('assistant', fullResponse, _flProvHf)") !== -1);
  assert.ok(app.indexOf("saveMessage('assistant', fullResponse, _flProvStream)") !== -1);
  assert.ok(app.indexOf("saveMessage('assistant', meshMsg)") !== -1);
  assert.ok(app.indexOf('async function saveMessage(role, content, prov)') !== -1);
});

check(2, 'a connected local badge names the mind and the count', function () {
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  sb.owUpdateStatusBadge(true, 2);
  const text = document.getElementById('ollamaStatusBadge').textContent;
  assert.ok(text.indexOf('\u25CF qwen2.5:3b' + DOT + 'Ollama connected (2 models)') !== -1, text);
});

check(2, 'the ollama-setup summary reads the real model first', function () {
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b' });
  sb.updateSummary('ollama-setup');
  const text = document.querySelector('[data-accordion="ollama-setup"] .fl-accordion-summary').textContent;
  assert.ok(text.indexOf('Connected \u2014 qwen2.5:3b') !== -1 || text.indexOf('Connected — qwen2.5:3b') !== -1, text);
});

check(16, 'new room lines do not add a listener on the reply chip, and the picker export stays', function () {
  assert.ok(chipSrc.indexOf('addEventListener') === -1);
  assert.ok(app.indexOf('InferenceRouter.syncName') !== -1);
  assert.ok(pickerSrc.indexOf('nowLine: nowLine') !== -1);
});

check(5, 'streaming updateStatus returns before it renames the line', function () {
  resetState({ isLocal: true, provider: 'ollama', ollamaModel: 'qwen2.5:3b', isStreaming: true });
  document.getElementById('statusText').textContent = 'KEEP';
  sb.updateStatus();
  assert.strictEqual(document.getElementById('statusText').textContent, 'KEEP');
  state.isStreaming = false;
});

Promise.all(pending).then(function () {
  console.log('ALL ' + n + ' CHECKS PASSED');
}).catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
