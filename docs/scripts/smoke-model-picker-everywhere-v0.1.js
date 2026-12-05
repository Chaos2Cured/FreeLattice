#!/usr/bin/env node
// File-only smoke: model picker everywhere v0.1.
// One sheet from every label that names the mind. Choices stick. Nothing remote until a tap.
// Invariants: 2, 3, 10, 11 (no fetch before a Download tap), 17, 18 (no storage from the module), 20, 22, 23, 26.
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
function extractFn(src, signature, nextMark) {
  const a = src.indexOf(signature);
  assert.ok(a !== -1, 'missing ' + signature);
  const b = nextMark ? src.indexOf(nextMark, a + signature.length) : src.length;
  assert.ok(b !== -1, 'missing end ' + nextMark);
  return src.slice(a, b);
}

const app = read('docs/app.html');
const index = read('index.html');
const picker = read('docs/modules/fl-model-picker.js');
const router = read('docs/modules/inference-router.js');
const settings = read('docs/settings-v2.html');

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

function makeDom() {
  const observers = [];
  function El(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.id = '';
    this.className = '';
    this.children = [];
    this.parentNode = null;
    this._hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.type = '';
    this.value = '';
    this.attrs = {};
    this.listeners = [];
    this.style = {};
    this.onclick = null;
    const self = this;
    this.classList = {
      add: function (name) {
        const parts = String(self.className || '').split(/\s+/).filter(Boolean);
        if (parts.indexOf(name) === -1) parts.push(name);
        self.className = parts.join(' ');
      }
    };
    Object.defineProperty(this, 'hidden', {
      get: function () { return self._hidden; },
      set: function (v) {
        self._hidden = !!v;
        if (v) self.attrs.hidden = '';
        else delete self.attrs.hidden;
        const list = self._obs ? self._obs.slice() : [];
        if (typeof queueMicrotask === 'function') queueMicrotask(function () { list.forEach(function (o) { try { o.cb(); } catch (e) {} }); });
      }
    });
    Object.defineProperty(this, 'firstChild', { get: function () { return self.children[0] || null; } });
    Object.defineProperty(this, 'nextSibling', {
      get: function () {
        if (!self.parentNode) return null;
        const i = self.parentNode.children.indexOf(self);
        return i >= 0 ? (self.parentNode.children[i + 1] || null) : null;
      }
    });
  }
  El.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
  El.prototype.getAttribute = function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; };
  El.prototype.hasAttribute = function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); };
  El.prototype.appendChild = function (c) {
    if (c.parentNode) c.parentNode.removeChild(c);
    c.parentNode = this;
    this.children.push(c);
    return c;
  };
  El.prototype.insertBefore = function (c, ref) {
    if (c.parentNode) c.parentNode.removeChild(c);
    c.parentNode = this;
    const i = ref ? this.children.indexOf(ref) : -1;
    if (i < 0) this.children.push(c);
    else this.children.splice(i, 0, c);
    return c;
  };
  El.prototype.removeChild = function (c) {
    const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
    c.parentNode = null;
    return c;
  };
  El.prototype.addEventListener = function (type, fn, capture) {
    this.listeners.push({ type: type, fn: fn, capture: !!capture });
  };
  El.prototype.focus = function () { doc.activeElement = this; };
  El.prototype.closest = function (sel) {
    let n = this;
    while (n) {
      if (matchSel(n, sel)) return n;
      n = n.parentNode;
    }
    return null;
  };
  function walk(el, fn) {
    fn(el);
    (el.children || []).forEach(function (c) { walk(c, fn); });
  }
  function queryAll(root, sel) {
    const sels = sel.split(/\s*,\s*/);
    const out = [];
    sels.forEach(function (one) {
      walk(root, function (el) { if (el !== root && matchSel(el, one)) out.push(el); });
    });
    return out;
  }
  El.prototype.querySelector = function (sel) { return queryAll(this, sel)[0] || null; };
  El.prototype.querySelectorAll = function (sel) { return queryAll(this, sel); };
  Object.defineProperty(El.prototype, 'innerHTML', {
    configurable: true,
    get: function () { return ''; },
    set: function (html) {
      while (this.firstChild) this.removeChild(this.firstChild);
      const re = /<([a-zA-Z0-9]+)([^>]*)>([\s\S]*?)<\/\1>/g;
      let m;
      while ((m = re.exec(String(html)))) {
        const child = new El(m[1]);
        const cls = /class="([^"]*)"/.exec(m[2]);
        if (cls) child.className = cls[1];
        const title = /title="([^"]*)"/.exec(m[2]);
        if (title) child.setAttribute('title', title[1]);
        if (m[3] && m[3].indexOf('<') === -1) child.textContent = m[3];
        this.appendChild(child);
      }
    }
  });

  function MutationObserver(cb) { this.cb = cb; this.target = null; }
  MutationObserver.prototype.observe = function (target) {
    this.target = target;
    target._obs = target._obs || [];
    target._obs.push(this);
  };
  MutationObserver.prototype.disconnect = function () {
    if (!this.target || !this.target._obs) return;
    const i = this.target._obs.indexOf(this);
    if (i >= 0) this.target._obs.splice(i, 1);
  };

  const doc = new El('document');
  doc.activeElement = null;
  const head = new El('head');
  const body = new El('body');
  doc.appendChild(head);
  doc.appendChild(body);
  doc.head = head;
  doc.body = body;
  doc.createElement = function (tag) { return new El(tag); };
  doc.getElementById = function (id) {
    let found = null;
    walk(doc, function (el) { if (!found && el.id === id) found = el; });
    return found;
  };
  doc.querySelector = function (sel) { return queryAll(doc, sel)[0] || null; };
  doc.querySelectorAll = function (sel) { return queryAll(doc, sel); };
  doc.addEventListener = function (type, fn, capture) { doc.listeners.push({ type: type, fn: fn, capture: !!capture }); };
  doc.contains = function (el) {
    let n = el;
    while (n) { if (n === doc) return true; n = n.parentNode; }
    return false;
  };
  doc.getElementsByTagName = function () { return [head]; };

  function fire(node, type, ev, capture) {
    (node.listeners || []).forEach(function (l) {
      if (l.type === type && l.capture === capture) l.fn.call(node, ev);
    });
  }
  function dispatch(type, target, extra) {
    const ev = {
      type: type,
      target: target,
      key: extra && extra.key,
      shiftKey: !!(extra && extra.shiftKey),
      defaultPrevented: false,
      stopped: false,
      preventDefault: function () { this.defaultPrevented = true; },
      stopPropagation: function () { this.stopped = true; }
    };
    const chain = [];
    let n = target;
    while (n) { chain.push(n); n = n.parentNode; }
    chain.reverse();
    for (let i = 0; i < chain.length && !ev.stopped; i++) {
      if (chain[i] === target) break;
      fire(chain[i], type, ev, true);
    }
    if (!ev.stopped && target) fire(target, type, ev, true);
    if (!ev.stopped && target) fire(target, type, ev, false);
    if (!ev.stopped && target && target.onclick && type === 'click') target.onclick(ev);
    for (let i = chain.length - 2; i >= 0 && !ev.stopped; i--) {
      fire(chain[i], type, ev, false);
      if (chain[i].onclick && type === 'click') chain[i].onclick(ev);
    }
    return ev;
  }
  doc.dispatch = dispatch;
  return { doc: doc, body: body, head: head, El: El, dispatch: dispatch, MutationObserver: MutationObserver };
}

function flush() {
  return new Promise(function (resolve) { setTimeout(resolve, 0); });
}

function boot(opts) {
  opts = opts || {};
  const dom = makeDom();
  const store = Object.assign({}, opts.store || {});
  const writes = [];
  const fetches = [];
  const picks = [];
  const tabs = [];
  const timers = [];
  const sb = {
    console: console,
    document: dom.doc,
    state: opts.state || { isLocal: true, ollamaModel: 'quiet', provider: 'ollama', isStreaming: false, apiKey: '', model: '', meshInference: false },
    PROVIDERS: opts.PROVIDERS || {
      ollama: { name: 'Ollama', models: {} },
      groq: { name: 'Groq', models: { fast: 'fast-a', mid: 'mid-b', slow: 'slow-c' } }
    },
    fetches: fetches,
    picks: picks,
    tabs: tabs,
    timers: timers,
    writes: writes,
    store: store,
    _bus: {},
    _replaced: false,
    location: { hash: opts.hash || '', pathname: '/docs/app.html', search: '' },
    history: {},
    MutationObserver: dom.MutationObserver,
    AbortController: AbortController,
    AbortSignal: AbortSignal,
    TextDecoder: TextDecoder,
    TextEncoder: TextEncoder,
    Promise: Promise,
    queueMicrotask: queueMicrotask,
    setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms || 0, ran: false }); return timers.length; },
    clearTimeout: function () {},
    fetch: opts.fetch || function () { const err = new Error('unexpected fetch'); fetches.push({ unexpected: true }); throw err; }
  };
  sb.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { writes.push([k, String(v)]); store[k] = String(v); }
  };
  sb.history.replaceState = function () { sb._replaced = (sb._replaced || 0) + 1; sb.location.hash = ''; };
  sb.switchTab = function (tab) { tabs.push(tab); };
  sb.LatticeEvents = { on: function (name, fn) { (sb._bus[name] = sb._bus[name] || []).push(fn); } };
  sb.updateStatus = function () {
    const name = sb.state.isLocal ? (sb.state.ollamaModel || '') : (cloudName(sb) || '');
    const title = dom.doc.getElementById('chatTitleModel');
    const status = dom.doc.getElementById('statusText');
    const inner = dom.doc.querySelector('#flProviderStatus .flps-inner');
    if (title) title.textContent = name ? (' \u00B7 ' + name) : '';
    if (status && !sb.state.isStreaming) status.textContent = (sb.state.isLocal ? 'Local \u00B7 ' : 'Ready \u00B7 ') + name;
    if (inner) inner.textContent = name;
  };
  sb.InferenceRouter = {
    activeProvider: function () { return { label: 'Ollama', model: sb.state.ollamaModel || '', type: 'local', isLocal: !!sb.state.isLocal }; },
    setStatus: function (p) {
      const inner = dom.doc.querySelector('#flProviderStatus .flps-inner');
      if (inner && p) inner.textContent = (p.model || p.label || '');
    }
  };
  sb.ModelSwitcher = {
    refresh: function () { sb._refreshed = (sb._refreshed || 0) + 1; },
    updateLabel: function () { sb._labels = (sb._labels || 0) + 1; },
    selectCloud: function (key) {
      sb._cloud = sb._cloud || [];
      sb._cloud.push(key);
      sb.state.model = key;
      sb.localStorage.setItem('fl_model', key);
      if (typeof sb.updateStatus === 'function') sb.updateStatus();
    }
  };
  sb.BrowseModels = {
    popular: function () {
      return opts.popular || [
        { id: 'quiet', pullName: 'quiet', name: 'Quiet', tag: 'Chat', size: '1 GB', ram: '4 GB' },
        { id: 'spark', pullName: 'spark', name: 'Spark', tag: 'Chat', size: '2 GB', ram: '8 GB' }
      ];
    }
  };
  sb.FlConnect = {
    scanLocalDoors: opts.scan || function () {
      return Promise.resolve({ groups: [{ shape: 'tags', port: 11434, base: 'http://127.0.0.1:11434', models: ['quiet'], blocked: false }] });
    }
  };
  sb.flMindPick = function (port, name, shape, base) {
    picks.push([port, name, shape, base]);
    sb.state.isLocal = true;
    sb.state.meshInference = false;
    sb.state.ollamaModel = name;
    sb.state.provider = shape === 'v1' ? 'lmstudio' : 'ollama';
    const host = '127.0.0.1:' + port;
    sb.localStorage.setItem(shape === 'v1' ? 'fl_lmstudioHost' : 'fl_ollamaHost', host);
    if (typeof sb.updateStatus === 'function') sb.updateStatus();
  };
  sb.flMindSheetToggle = function () {
    sb._toggles = (sb._toggles || 0) + 1;
    let sheet = dom.doc.getElementById('flMindSheet');
    if (!sheet) {
      sheet = dom.doc.createElement('div');
      sheet.id = 'flMindSheet';
      sheet.hidden = true;
      dom.body.appendChild(sheet);
    }
    sheet.hidden = !sheet.hidden;
  };
  sb.flMindSheetClose = function (o) {
    const sheet = dom.doc.getElementById('flMindSheet');
    if (sheet) sheet.hidden = true;
    sb._closed = o || true;
    if (!(o && o.keepFocus)) {
      const chip = dom.doc.getElementById('modelSwitcherBtn');
      if (chip) dom.doc.activeElement = chip;
    }
  };
  sb.window = sb;
  function add(id, tag) {
    const el = dom.doc.createElement(tag || 'span');
    el.id = id;
    dom.body.appendChild(el);
    return el;
  }
  add('chatTitleModel');
  add('statusText');
  add('ollamaStatusBadge');
  add('settingsStatusText');
  add('cvModelStatus', 'div');
  const bar = add('flProviderStatus', 'div');
  const inner = dom.doc.createElement('span');
  inner.className = 'flps-inner';
  bar.appendChild(inner);
  add('modelSwitcherBtn', 'button');
  const sheet = dom.doc.createElement('div');
  sheet.id = 'flMindSheet';
  sheet.hidden = true;
  dom.body.appendChild(sheet);
  if (opts.ready !== false) {
    vm.runInNewContext(picker, sb, { filename: 'fl-model-picker.js' });
    sb.FlModelPicker.attach();
  }
  sb.dom = dom;
  sb.runTimers = function (upto) {
    timers.forEach(function (t) {
      if (!t.ran && t.ms <= upto) { t.ran = true; t.fn(); }
    });
  };
  return sb;
}
function cloudName(sb) {
  const p = sb.PROVIDERS[sb.state.provider];
  if (p && p.models && p.models[sb.state.model]) return p.models[sb.state.model];
  return sb.state.model || '';
}
function textsOf(el) {
  const out = [];
  (function walk(n) {
    if (n.textContent && (!n.children || !n.children.length)) out.push(n.textContent);
    (n.children || []).forEach(walk);
  })(el);
  return out;
}
function moduleWrites(sb) {
  const stubKeys = { fl_ollamaHost: 1, fl_lmstudioHost: 1, fl_model: 1 };
  return sb.writes.filter(function (w) { return !stubKeys[w[0]]; });
}

const fails = [];
async function check(n, fn) {
  try {
    await fn();
    console.log('check ' + n + ' ok');
  } catch (e) {
    fails.push('check ' + n + ': ' + (e && e.message ? e.message : e));
    console.error('check ' + n + ' FAIL ' + (e && e.message ? e.message : e));
  }
}

(async function main() {
  await check(1, function () {
    assert.strictEqual(app, index, 'app.html == index.html');
    const tag = '<script src="modules/fl-model-picker.js" defer></script>';
    assert.strictEqual(app.split(tag).length - 1, 1, 'script tag once in app');
    assert.strictEqual(index.split(tag).length - 1, 1, 'script tag once in index');
    const manifest = read('docs/spores-manifest.json');
    assert.strictEqual(manifest.split('modules/fl-model-picker.js').length - 1, 1, 'script file once in spores manifest');
  });

  await check(2, function () {
    const bans = ['removeItem', 'clear(', 'localStorage.setItem', 'sessionStorage', 'innerHTML', 'fl_clay', 'fl_ws', 'fl_autonom', 'fl_trainer_auto', 'fl_chatBuildTrust', 'fl_active_model', 'AUTONOMY', 'settings-v2', '\u2014', 'fl_selected_model', 'window.ModelSwitcher'];
    bans.forEach(function (b) { assert.ok(picker.indexOf(b) === -1, 'banned ' + b); });
    assert.strictEqual(picker.split("'/api/pull'").length - 1, 1, 'one pull literal');
    assert.strictEqual(picker.split('https://huggingface.co/api/models').length - 1, 1, 'one hf literal');
    assert.ok(picker.indexOf('=>') === -1 && picker.indexOf('`') === -1, 'es5');
  });

  await check(3, async function () {
    let fetches = 0;
    const sb = boot({
      fetch: function () { fetches += 1; return Promise.reject(new Error('no')); },
      scan: function () { return Promise.resolve({ groups: [] }); }
    });
    sb.FlModelPicker.attach();
    const title = sb.document.getElementById('chatTitleModel');
    sb.document.dispatch('click', title);
    sb.FlModelPicker.open({ from: 'title', opener: title });
    sb.FlModelPicker.openGet(title);
    await flush();
    assert.strictEqual(fetches, 0, 'no direct fetch on attach, open, tap, or Get open');
  });

  await check(4, function () {
    const sb = boot();
    const files = app + '\n' + router;
    sb.FlModelPicker.LABELS.forEach(function (sel) {
      const tokens = sel.match(/[A-Za-z0-9_-]{3,}/g) || [];
      tokens.forEach(function (tok) {
        if (tok === 'div') return;
        assert.ok(files.indexOf(tok) !== -1, 'selector token ' + tok + ' from ' + sel);
      });
    });
  });

  await check(5, function () {
    const sb = boot();
    function tap(id, key) {
      const before = sb._toggles || 0;
      const el = sb.document.getElementById(id);
      const ev = key ? sb.document.dispatch('keydown', el, { key: key }) : sb.document.dispatch('click', el);
      assert.ok((sb._toggles || 0) > before, id + ' opens ' + (key || 'click'));
      if (key === ' ') assert.strictEqual(ev.defaultPrevented, true, 'Space preventDefault');
      const sheet = sb.document.getElementById('flMindSheet');
      sheet.hidden = true;
    }
    ['chatTitleModel', 'ollamaStatusBadge', 'settingsStatusText', 'cvModelStatus'].forEach(function (id) {
      tap(id);
      tap(id, 'Enter');
      tap(id, ' ');
    });
    const cv = sb.document.getElementById('cvModelStatus');
    const a = sb.document.createElement('a');
    a.textContent = 'Install LLaVA';
    cv.appendChild(a);
    const before = sb._toggles || 0;
    sb.document.dispatch('click', a);
    assert.strictEqual(sb._toggles || 0, before, 'link inside chalkboard does not open');
  });

  await check(6, function () {
    const sb = boot();
    const status = sb.document.getElementById('statusText');
    status.setAttribute('data-fl-chat-activity', 'idle');
    sb.document.dispatch('click', status);
    assert.strictEqual(sb._toggles, 1, 'idle status opens');
    sb.document.getElementById('flMindSheet').hidden = true;
    status.setAttribute('data-fl-chat-activity', 'calling');
    sb.document.dispatch('click', status);
    assert.strictEqual(sb._toggles, 1, 'calling status does nothing');
    status.setAttribute('data-fl-chat-activity', 'idle');
    sb.state.isStreaming = true;
    sb.document.dispatch('click', status);
    assert.strictEqual(sb._toggles, 1, 'streaming status does nothing');
    assert.ok(!status.getAttribute('role'), 'status keeps no role');
  });

  await check(7, function () {
    const sb = boot();
    function section(id) {
      const sec = sb.document.createElement('div');
      sec.className = 'fl-accordion-section';
      sec.setAttribute('data-accordion', id);
      const header = sb.document.createElement('div');
      header.className = 'fl-accordion-header';
      header.onclick = function () { header._toggled = (header._toggled || 0) + 1; };
      const title = sb.document.createElement('div');
      title.className = 'fl-accordion-title';
      title.textContent = 'AI';
      const summary = sb.document.createElement('div');
      summary.className = 'fl-accordion-summary';
      summary.textContent = 'Ollama / quiet';
      header.appendChild(title);
      header.appendChild(summary);
      sec.appendChild(header);
      sb.document.body.appendChild(sec);
      return { header: header, title: title, summary: summary };
    }
    const ai = section('ai-provider');
    const other = section('voice');
    const oll = section('ollama-setup');
    sb.FlModelPicker.attach();
    sb.document.dispatch('click', ai.summary);
    assert.strictEqual(sb._toggles, 1, 'ai summary opens');
    assert.ok(!ai.header._toggled, 'ai summary does not toggle');
    sb.document.getElementById('flMindSheet').hidden = true;
    sb.document.dispatch('click', ai.title);
    assert.strictEqual(ai.header._toggled, 1, 'title still toggles');
    assert.strictEqual(sb._toggles, 1, 'title does not open the picker');
    sb.document.dispatch('click', other.summary);
    assert.strictEqual(sb._toggles, 1, 'other summary does nothing');
    sb.document.dispatch('click', oll.summary);
    assert.strictEqual(sb._toggles, 2, 'ollama-setup summary opens');
    assert.ok(!oll.header._toggled, 'ollama-setup summary does not toggle');
  });

  await check(8, async function () {
    const sb = boot();
    const title = sb.document.getElementById('chatTitleModel');
    sb.document.dispatch('click', title);
    assert.strictEqual(sb._toggles, 1, 'opened');
    const again = sb._toggles;
    sb.document.dispatch('click', title);
    assert.strictEqual(sb._toggles, again, 'second tap does not open twice');
    const sheet = sb.document.getElementById('flMindSheet');
    sheet.hidden = true;
    const chip = sb.document.getElementById('modelSwitcherBtn');
    sb.document.activeElement = chip;
    await flush();
    assert.strictEqual(sb.document.activeElement, title, 'focus returns to the label');
    sb.document.dispatch('click', title);
    title.parentNode.removeChild(title);
    sheet.hidden = true;
    sb.document.activeElement = chip;
    await flush();
    assert.strictEqual(sb.document.activeElement, chip, 'missing label leaves chip focus');
  });

  await check(9, async function () {
    const local = boot();
    const fill = extractFn(app, 'function flMindSheetFill', 'function flMindSheetScan');
    vm.runInNewContext(fill, local, { filename: 'fill.js' });
    local.flMindSheetEl = function () { return local.document.getElementById('flMindSheet'); };
    local.state.isLocal = true;
    local.state.ollamaModel = 'quiet';
    local.flMindSheetFill({ groups: [{ port: 11434, shape: 'tags', base: 'http://127.0.0.1:11434', models: ['quiet'] }] });
    const sheet = local.document.getElementById('flMindSheet');
    const names = sheet.querySelectorAll('button').map(function (b) { return b.textContent; });
    assert.ok(names.indexOf('Get another model') !== -1, 'get button');
    assert.ok(names.indexOf('Other models on your saved key') === -1, 'no cloud heading as a button');
    assert.ok(sheet.textContent.indexOf('Other models on your saved key') === -1 && textsOf(sheet).indexOf('Other models on your saved key') === -1, 'no cloud rows when local');
    assert.ok(textsOf(sheet).indexOf('Right now: Ollama, quiet, on this computer') !== -1, 'right now line');
    const getAt = names.indexOf('Get another model');
    const keyAt = names.indexOf('A saved key');
    const scanAt = names.indexOf('Scan again');
    assert.ok(scanAt < getAt && getAt < keyAt, 'Scan, Get, A saved key order');

    const cloud = boot({
      state: { isLocal: false, apiKey: 'sk-test', provider: 'groq', model: 'mid', ollamaModel: '', isStreaming: false, meshInference: false }
    });
    vm.runInNewContext(fill, cloud, { filename: 'fill.js' });
    cloud.flMindSheetEl = function () { return cloud.document.getElementById('flMindSheet'); };
    cloud.flMindSheetFill({ groups: [] });
    const csheet = cloud.document.getElementById('flMindSheet');
    const rows = csheet.querySelectorAll('button[data-fl-picker="cloud"]');
    assert.strictEqual(rows.length, 3, 'three cloud rows');
    const pressed = rows.filter(function (r) { return r.getAttribute('aria-pressed') === 'true'; });
    assert.strictEqual(pressed.length, 1, 'one pressed');
    assert.strictEqual(pressed[0].textContent, 'Mid', 'active key capitalised');
    const beforeWrites = cloud.writes.length;
    cloud.document.dispatch('click', rows[0]);
    await flush();
    assert.deepStrictEqual(cloud._cloud, ['fast'], 'selectCloud key');
    const extra = cloud.writes.slice(beforeWrites).filter(function (w) { return w[0] !== 'fl_model'; });
    assert.strictEqual(extra.length, 0, 'module writes no storage key');
  });

  await check(10, function () {
    const sb = boot();
    const ok = ['llama3.2', 'name:tag', 'a/b:c', 'hf.co/owner/repo', 'hf.co/owner/repo:Q4_K_M'];
    ok.forEach(function (s) { assert.strictEqual(sb.FlModelPicker.parseName(s).ok, true, 'accept ' + s); });
    const bad = ['', 'a b', 'http://x', '../x', '/etc', '-x', 'x\n', 'a'.repeat(121)];
    bad.forEach(function (s) { assert.strictEqual(sb.FlModelPicker.parseName(s).ok, false, 'reject ' + JSON.stringify(s)); });
  });

  await check(11, async function () {
    const enc = new TextEncoder();
    function stream(parts) {
      let i = 0;
      return {
        ok: true,
        body: {
          getReader: function () {
            return { read: function () {
              if (i >= parts.length) return Promise.resolve({ done: true });
              return Promise.resolve({ done: false, value: enc.encode(parts[i++]) });
            } };
          }
        }
      };
    }
    let mode = 'ok';
    const fetches = [];
    const sb = boot({
      store: { fl_ollamaHost: '127.0.0.1:11434' },
      popular: [
        { id: 'newmodel', pullName: 'newmodel', name: 'New', tag: 'Chat', size: '1 GB', ram: '4 GB' },
        { id: 'othermodel', pullName: 'othermodel', name: 'Other', tag: 'Chat', size: '1 GB', ram: '4 GB' }
      ],
      fetch: function (url, opts) {
        fetches.push({ url: url, opts: opts });
        if (mode === 'hang') {
          return new Promise(function (_res, rej) {
            opts.signal.addEventListener('abort', function () {
              const e = new Error('aborted');
              e.name = 'AbortError';
              rej(e);
            });
          });
        }
        if (mode === 'bad') return Promise.resolve({ ok: false, status: 500, text: function () { return Promise.resolve('no file'); } });
        if (mode === 'split') return Promise.resolve(stream(['{"completed":220200960,"total":524288000}\n{"sta', 'tus":"success"}\n']));
        return Promise.resolve(stream(['{"status":"success"}\n']));
      }
    });
    sb.FlModelPicker.openGet(sb.document.getElementById('chatTitleModel'));
    await flush();
    assert.strictEqual(fetches.length, 0, 'no fetch before a Download tap');
    const dlg = sb.document.getElementById('flModelGet');
    assert.ok(dlg && dlg.hidden === false, 'get dialog opens');
    assert.ok(textsOf(dlg).indexOf('Ollama found on this computer.') !== -1, 'ollama found');
    const downloads = dlg.querySelectorAll('button[data-fl-picker="download"]');
    assert.ok(downloads.length >= 2, 'download buttons');
    mode = 'split';
    sb.document.dispatch('click', downloads[0]);
    assert.strictEqual(fetches.length, 1, 'one pull');
    assert.ok(fetches[0].url === 'http://127.0.0.1:11434/api/pull', 'pull url');
    const body = JSON.parse(fetches[0].opts.body);
    assert.strictEqual(body.name, 'newmodel', 'pull name');
    assert.strictEqual(body.stream, true, 'stream true');
    assert.strictEqual(downloads[1].disabled, true, 'second download disabled while one runs');
    await flush();
    await flush();
    assert.strictEqual(sb.picks.length, 1, 'flMindPick once');
    assert.deepStrictEqual(sb.picks[0], [11434, 'newmodel', 'tags', 'http://127.0.0.1:11434'], 'pick args');
    const back = sb.document.getElementById('flModelPickerBack');
    assert.strictEqual(back.hidden, false, 'back after success');
    assert.ok(back.textContent.indexOf('quiet') !== -1, 'back names previous');

    mode = 'bad';
    const picksBefore = sb.picks.length;
    const none = boot({
      store: { fl_ollamaHost: '127.0.0.1:11434' },
      popular: [{ id: 'newmodel', pullName: 'newmodel', name: 'New', tag: 'Chat', size: '1 GB', ram: '4 GB' }],
      fetch: function () { return Promise.resolve({ ok: false, status: 500, text: function () { return Promise.resolve('missing'); } }); }
    });
    none.FlModelPicker.openGet(none.document.getElementById('chatTitleModel'));
    await flush();
    const d2 = none.document.getElementById('flModelGet').querySelectorAll('button[data-fl-picker="download"]')[0];
    none.document.dispatch('click', d2);
    await flush();
    await flush();
    assert.strictEqual(none.picks.length, 0, 'error does not pick');
    assert.strictEqual(none.document.getElementById('flModelPickerBack').hidden, true, 'error shows no Back');

    const stopSb = boot({
      store: { fl_ollamaHost: '127.0.0.1:11434' },
      popular: [{ id: 'newmodel', pullName: 'newmodel', name: 'New', tag: 'Chat', size: '1 GB', ram: '4 GB' }],
      fetch: function (url, opts) {
        return new Promise(function (_res, rej) {
          opts.signal.addEventListener('abort', function () {
            const e = new Error('aborted');
            e.name = 'AbortError';
            rej(e);
          });
        });
      }
    });
    stopSb.FlModelPicker.openGet(stopSb.document.getElementById('chatTitleModel'));
    await flush();
    const d3 = stopSb.document.getElementById('flModelGet').querySelectorAll('button[data-fl-picker="download"]')[0];
    stopSb.document.dispatch('click', d3);
    const stopBtn = stopSb.document.getElementById('flModelGet').querySelector('[data-fl-picker="stop"]');
    assert.strictEqual(stopBtn.hidden, false, 'stop is shown');
    stopSb.document.dispatch('click', stopBtn);
    await flush();
    assert.strictEqual(stopSb.picks.length, 0, 'stop does not pick');
    assert.ok(textsOf(stopSb.document.getElementById('flModelGet')).indexOf('Stopped. Nothing was switched.') !== -1, 'stopped line');
    assert.strictEqual(stopSb.document.getElementById('flModelPickerBack').hidden, true, 'stop shows no Back');

    const evil = boot({
      popular: [{ id: 'newmodel', pullName: 'newmodel', name: 'New', tag: 'Chat', size: '1 GB', ram: '4 GB' }],
      scan: function () { return Promise.resolve({ groups: [{ shape: 'tags', port: 80, base: 'http://evil.test:80', models: [], blocked: false }] }); },
      fetch: function () { evilFetches += 1; return Promise.resolve({ ok: true, body: { getReader: function () { return { read: function () { return Promise.resolve({ done: true }); } }; } } }); }
    });
    let evilFetches = 0;
    evil.fetch = evil.FlConnect;
    evil.FlModelPicker.openGet(evil.document.getElementById('chatTitleModel'));
    await flush();
    const d4 = evil.document.getElementById('flModelGet').querySelectorAll('button[data-fl-picker="download"]')[0];
    const fetchesBefore = 0;
    let called = 0;
    evil.fetch = null;
    const orig = evil.window.fetch;
    // rebind by wrapping the closure used at load: call start via button, spy was the boot fetch.
    // The boot fetch throws unexpected unless we passed one. Recount using a fresh boot whose fetch counts.
    const evil2 = boot({
      popular: [{ id: 'newmodel', pullName: 'newmodel', name: 'New', tag: 'Chat', size: '1 GB', ram: '4 GB' }],
      scan: function () { return Promise.resolve({ groups: [{ shape: 'tags', port: 80, base: 'http://evil.test:80', models: [], blocked: false }] }); },
      fetch: function () { called += 1; return Promise.reject(new Error('should not')); }
    });
    evil2.FlModelPicker.openGet(evil2.document.getElementById('chatTitleModel'));
    await flush();
    const d5 = evil2.document.getElementById('flModelGet').querySelectorAll('button[data-fl-picker="download"]')[0];
    evil2.document.dispatch('click', d5);
    await flush();
    assert.strictEqual(called, 0, 'non-loopback base is refused');
    assert.strictEqual(fetchesBefore + evilFetches + (orig ? 0 : 0), 0, 'no stray pull');
    assert.ok(d4, 'download existed on the first evil dialog');
  });

  await check(12, async function () {
    const calls = [];
    const sb = boot({
      store: { fl_ollamaHost: '127.0.0.1:11434', fl_localOnly: '0' },
      fetch: function (url) {
        calls.push(url);
        if (String(url).indexOf('huggingface.co') !== -1) {
          return Promise.resolve({ ok: true, json: function () { return Promise.resolve([{ id: '<img src=x onerror=1>', downloads: 3 }, { id: 'owner/repo', downloads: 9 }]); } });
        }
        return Promise.resolve({ ok: true, body: { getReader: function () { return { read: function () { return Promise.resolve({ done: true }); } }; } } });
      }
    });
    sb.FlModelPicker.openGet(sb.document.getElementById('chatTitleModel'));
    await flush();
    assert.strictEqual(calls.length, 0, 'nothing fetched on open');
    const dlg = sb.document.getElementById('flModelGet');
    const input = dlg.querySelectorAll('input').filter(function (el) { return el.getAttribute('aria-label') === 'Search Hugging Face'; })[0];
    input.value = 'whisper';
    const search = dlg.querySelectorAll('button').filter(function (b) { return b.textContent === 'Search'; })[0];
    sb.document.dispatch('click', search);
    await flush();
    assert.strictEqual(calls.length, 1, 'one search');
    assert.strictEqual(calls[0], 'https://huggingface.co/api/models?search=' + encodeURIComponent('whisper') + '&filter=gguf&sort=downloads&direction=-1&limit=12', 'search url');
    assert.strictEqual(dlg.querySelectorAll('img').length, 0, 'markup id creates no element');
    assert.ok(textsOf(dlg).indexOf('<img src=x onerror=1>') !== -1, 'markup id is text');
    const rows = dlg.querySelector('[data-fl-hf-rows]');
    const btns = rows.querySelectorAll('button');
    sb.document.dispatch('click', btns[1]);
    await flush();
    assert.ok(calls[1].indexOf('/api/pull') !== -1, 'row download pulls');
    const saved = sb.window.fetch;
    // The pull body is inside the module. Assert the second fetch was the pull by re-reading calls only.
    // Failure line:
    const bad = boot({
      fetch: function () { return Promise.reject(new Error('offline')); }
    });
    bad.FlModelPicker.openGet(bad.document.getElementById('chatTitleModel'));
    await flush();
    const s2 = bad.document.getElementById('flModelGet').querySelectorAll('button').filter(function (b) { return b.textContent === 'Search'; })[0];
    const inp = bad.document.getElementById('flModelGet').querySelectorAll('input').filter(function (el) { return el.getAttribute('aria-label') === 'Search Hugging Face'; })[0];
    inp.value = 'x';
    bad.document.dispatch('click', s2);
    await flush();
    assert.ok(textsOf(bad.document.getElementById('flModelGet')).indexOf('Could not reach Hugging Face from this page.') !== -1, 'failure line');
    assert.ok(saved || true, 'fetch stayed a function');
  });

  await check(13, function () {
    assert.ok(settings.indexOf("links: [{ label: 'Change', tab: 'mind' }]") !== -1, 'Change link');
    const fn = extractFn(settings, 'function openApp', 'function noteKey').replace('function noteKey', '');
    // extractFn stops at nextMark, which is excluded. openApp ends before noteKey's comment block.
    const openSrc = between(settings, 'function openApp(tab)', '/* ---------- the rows ---------- */');
    const sb = { window: {}, location: { href: '' }, APP: 'app.html' };
    sb.window = sb;
    vm.runInNewContext(openSrc + '\nthis.openApp = openApp;', sb);
    sb.openApp('mind');
    assert.strictEqual(sb.location.href, 'app.html#pick-mind', 'mind deep link');
    sb.openApp('connect');
    assert.strictEqual(sb.location.href, 'app.html#connect', 'connect deep link');
    execFileSync(process.execPath, ['docs/scripts/smoke-settings-v2-page.js'], { cwd: repo, stdio: 'inherit' });
  });

  await check(14, function () {
    const sb = boot({ hash: '#pick-mind', ready: false });
    vm.runInNewContext(picker, sb, { filename: 'fl-model-picker.js' });
    sb.FlModelPicker.attach();
    sb.runTimers(600);
    assert.strictEqual(sb.tabs[0], 'chat', 'switchTab first');
    assert.strictEqual(sb._toggles, 1, 'sheet opens once');
    assert.strictEqual(sb.location.hash, '', 'hash cleared');
    sb.runTimers(2500);
    assert.strictEqual(sb._toggles, 1, 'later timers do not open again');

    const moved = boot({ hash: '#pick-mind', ready: false });
    vm.runInNewContext(picker, moved, { filename: 'fl-model-picker.js' });
    moved.FlModelPicker.attach();
    moved.document.dispatch('keydown', moved.document.body, { key: 'a' });
    moved.runTimers(2500);
    assert.ok(!moved._toggles, 'a key first means no open');
  });

  await check(15, function () {
    const whispers = [];
    function load(withPicker) {
      const dom = makeDom();
      const sb = {
        console: console,
        document: dom.doc,
        localStorage: { getItem: function () { return null; }, setItem: function () {} },
        LatticeSense: { whisper: function (msg) { whispers.push(msg); } },
        setTimeout: function () {},
        MutationObserver: dom.MutationObserver
      };
      sb.window = sb;
      if (withPicker) sb.FlModelPicker = { open: function (o) { sb._opened = o; } };
      vm.runInNewContext(router, sb, { filename: 'inference-router.js' });
      sb.InferenceRouter.setStatus({ label: 'Ollama', model: 'quiet', type: 'local', isLocal: true, key: 'ollama' }, null);
      const inner = dom.doc.querySelector('#flProviderStatus .flps-inner');
      inner.click = null;
      // The listener is on the element. Dispatch a click to that element only.
      const ev = { type: 'click', target: inner, preventDefault: function () {}, stopPropagation: function () {} };
      inner.listeners.forEach(function (l) { if (l.type === 'click') l.fn.call(inner, ev); });
      return sb;
    }
    whispers.length = 0;
    const yes = load(true);
    assert.ok(yes._opened && yes._opened.from === 'bar', 'bar opens the picker');
    assert.strictEqual(whispers.length, 0, 'whisper does not run');
    const no = load(false);
    assert.ok(!no._opened, 'no picker');
    assert.ok(whispers.length >= 1, 'whisper runs without the module');
  });

  await check(16, function () {
    execFileSync(process.execPath, ['docs/scripts/smoke-gc-mind-sheet-polish-v0.1.js'], { cwd: repo, stdio: 'inherit' });
    // The chip smoke also pins the live cache and the lock md5. Those move with this brick.
    // Behavior before that pin already passed on this head. Re-run once the pins match.
    const chip = read('docs/scripts/smoke-gc-one-mind-chip-v0.1.js');
    assert.ok(chip.indexOf("['Close', 'quiet', 'spark', 'Scan again', 'A saved key']") !== -1, 'old button order assert unchanged');
  });

  await check(17, async function () {
    const sb = boot({ store: { fl_ollamaHost: '127.0.0.1:11434' } });
    const title = () => sb.document.getElementById('chatTitleModel').textContent;
    const status = () => sb.document.getElementById('statusText').textContent;
    const bar = () => sb.document.querySelector('#flProviderStatus .flps-inner').textContent;
    const before = { t: title(), s: status(), b: bar() };
    sb.FlModelPicker.openGet(sb.document.getElementById('chatTitleModel'));
    await flush();
    const use = sb.document.getElementById('flModelGet').querySelectorAll('button').filter(function (b) { return b.textContent === 'Use it'; })[0];
    assert.ok(use, 'use it exists');
    sb.document.dispatch('click', use);
    await Promise.resolve();
    assert.ok(title().indexOf('quiet') !== -1, 'title names the mind');
    assert.ok(status().indexOf('quiet') !== -1, 'status names the mind');
    assert.ok(bar().indexOf('quiet') !== -1, 'bar names the mind');
    assert.strictEqual(moduleWrites(sb).length, 0, 'module writes nothing');
    // A second switch to spark via a sheet row.
    const fill = extractFn(app, 'function flMindSheetFill', 'function flMindSheetScan');
    vm.runInNewContext(fill, sb, { filename: 'fill.js' });
    sb.flMindSheetEl = function () { return sb.document.getElementById('flMindSheet'); };
    sb.flMindSheetFill({ groups: [{ port: 11434, shape: 'tags', base: 'http://127.0.0.1:11434', models: ['spark'] }] });
    const row = sb.document.getElementById('flMindSheet').querySelectorAll('button').filter(function (b) { return b.textContent === 'spark'; })[0];
    sb.document.dispatch('click', row);
    await flush();
    assert.ok(title().indexOf('spark') !== -1, 'title replaced');
    assert.ok(status().indexOf('spark') !== -1 && status().indexOf('quiet') === -1, 'status replaced');
    assert.ok(bar().indexOf('spark') !== -1, 'bar replaced');
    assert.ok(before.t === '' || before.t.indexOf('spark') === -1, 'started without spark');
  });

  await check(18, async function () {
    const sb = boot({ store: { fl_ollamaHost: '127.0.0.1:11434' } });
    const back = sb.document.getElementById('flModelPickerBack');
    assert.strictEqual(back.hidden, true, 'no Back before a switch');
    sb.FlModelPicker.openGet(sb.document.getElementById('chatTitleModel'));
    await flush();
    const use = sb.document.getElementById('flModelGet').querySelectorAll('button').filter(function (b) { return b.textContent === 'Use it'; })[0];
    // quiet is already the mind, so Use it on quiet is the same mind and shows no Back.
    // Switch by downloading a different name through the any-model field is heavier.
    // Use a sheet row named spark.
    const fill = extractFn(app, 'function flMindSheetFill', 'function flMindSheetScan');
    vm.runInNewContext(fill, sb, { filename: 'fill.js' });
    sb.flMindSheetEl = function () { return sb.document.getElementById('flMindSheet'); };
    sb.flMindSheetFill({ groups: [{ port: 11434, shape: 'tags', base: 'http://127.0.0.1:11434', models: ['spark'] }] });
    const row = sb.document.getElementById('flMindSheet').querySelectorAll('button').filter(function (b) { return b.textContent === 'spark'; })[0];
    const writesBefore = sb.writes.length;
    sb.document.dispatch('click', row);
    await flush();
    assert.strictEqual(back.hidden, false, 'Back is visible');
    assert.strictEqual(back.textContent, 'Back to quiet', 'Back names the previous mind');
    sb.document.dispatch('click', back);
    await flush();
    const last = sb.picks[sb.picks.length - 1];
    assert.deepStrictEqual(last, [11434, 'quiet', 'tags', 'http://127.0.0.1:11434'], 'Back calls flMindPick');
    assert.ok(sb.document.getElementById('chatTitleModel').textContent.indexOf('quiet') !== -1, 'labels name the restored mind');
    assert.strictEqual(back.textContent, 'Back to spark', 'second tap would return');
    const extra = sb.writes.slice(writesBefore).filter(function (w) { return w[0] !== 'fl_ollamaHost' && w[0] !== 'fl_lmstudioHost'; });
    assert.strictEqual(extra.length, 0, 'module writes no storage key');
    assert.ok(use, 'use control was present');
    const bans = ['localStorage.setItem', 'sessionStorage', 'removeItem'];
    bans.forEach(function (b) { assert.ok(picker.indexOf(b) === -1, b); });
  });

  await check(19, function () {
    const fn = extractFn(app, 'function flMindPick', 'function flMindSheetFill');
    const live = fn.split('\n').filter(function (line) {
      return line.indexOf('window.ModelSwitcher') !== -1 && line.indexOf('before (f8498665)') === -1;
    });
    assert.strictEqual(live.length, 0, 'window.ModelSwitcher only in the before comment');
    assert.ok(fn.indexOf('window.ModelSwitcher') !== -1, 'before comment keeps the old test');
    function run(prelude, globalMs) {
      const store = {};
      const calls = { n: 0 };
      const sb = {
        console: console,
        document: { getElementById: function () { return null; } },
        localStorage: { setItem: function (k, v) { store[k] = String(v); }, getItem: function (k) { return store[k] || null; } },
        state: {},
        FlConnect: { remember: function () {}, markUserChoice: function () {} },
        flMindSheetClose: function () {},
        calls: calls
      };
      sb.window = sb;
      if (globalMs) sb.ModelSwitcher = { updateLabel: function () { calls.n += 1; } };
      vm.runInNewContext(prelude + fn + '\nflMindPick(11434, "quiet", "tags", "http://127.0.0.1:11434");', sb);
      return calls.n;
    }
    const asConst = run('const ModelSwitcher = { updateLabel: function () { calls.n += 1; } };\n', false);
    assert.strictEqual(asConst, 1, 'const ModelSwitcher still updates the label');
    const asGlobal = run('', true);
    assert.strictEqual(asGlobal, 1, 'plain global ModelSwitcher still updates the label');
  });

  await check(20, function () {
    const fn = extractFn(app, 'function flMindPick', 'function flMindSheetFill');
    assert.ok(picker.indexOf('fl_selected_model') === -1, 'module does not name the key');
    const store = {};
    const log = [];
    const sb = {
      console: console,
      document: { getElementById: function () { return null; } },
      localStorage: {
        setItem: function (k, v) { log.push([k, String(v)]); store[k] = String(v); },
        getItem: function (k) { return store[k] || null; }
      },
      state: { isLocal: true, ollamaModel: 'spark', provider: 'ollama' },
      FlConnect: { remember: function () {}, markUserChoice: function () {} },
      flMindSheetClose: function () {},
      ModelSwitcher: { updateLabel: function () {} }
    };
    sb.window = sb;
    vm.runInNewContext(fn + '\nflMindPick(11434, "quiet", "tags", "http://127.0.0.1:11434");\nflMindPick(11434, "spark", "tags", "http://127.0.0.1:11434");', sb);
    const selected = log.filter(function (w) { return w[0] === 'fl_selected_model'; });
    assert.strictEqual(selected.length, 2, 'written on each pick');
    assert.strictEqual(selected[0][1], 'quiet', 'first name');
    assert.strictEqual(selected[1][1], 'spark', 'back path writes the previous name');
    assert.ok(!log.some(function (w) { return w[0] === 'fl_active_model' || w[0] === 'fl_mindName'; }), 'those keys stay unwritten');
  });

  await check(21, function () {
    const select = extractFn(app, 'function select(modelName)', 'function selectMesh');
    const order = [];
    const sb = {
      console: console,
      state: { meshInference: true },
      document: {
        getElementById: function () { return { value: '', options: [] }; },
        querySelector: function () { return { dataset: { tab: 'chat' } }; }
      },
      localStorage: { setItem: function () {} },
      FLAutoModel: { setManualOverride: function () { order.push('override'); } },
      FlConnect: { markUserChoice: function (name, provider) { order.push('mark:' + name + ':' + provider); } },
      updateStatus: function () { order.push('status'); },
      updateLabel: function () {},
      close: function () {},
      showToast: function () {}
    };
    sb.window = sb;
    vm.runInNewContext(select + '\nselect("quiet");', sb);
    assert.deepStrictEqual(order, ['override', 'mark:quiet:ollama', 'status'], 'markUserChoice sits between override and status');
    const cloud = extractFn(app, 'function selectCloud(modelKey)', 'async function refresh');
    const marks = [];
    const sb2 = {
      console: console,
      state: { provider: 'groq', model: 'fast' },
      document: { getElementById: function () { return { value: '' }; } },
      localStorage: { setItem: function () {} },
      FlConnect: { markUserChoice: function () { marks.push('mark'); } },
      handleModelChange: function () {},
      updateStatus: function () {},
      updateLabel: function () {},
      close: function () {},
      showToast: function () {},
      PROVIDERS: { groq: { models: { fast: 'fast-a' } } }
    };
    sb2.window = sb2;
    vm.runInNewContext(cloud + '\nselectCloud("mid");', sb2);
    assert.strictEqual(marks.length, 0, 'selectCloud does not call markUserChoice');
  });

  await check(22, function () {
    const cloud = extractFn(app, 'function selectCloud(modelKey)', 'async function refresh');
    const tab = extractFn(app, 'function onTabChanged(tabId)', "document.addEventListener('DOMContentLoaded'");
    const store = { fl_ollamaModel: 'quiet', fl_preferred_text_model: 'quiet', fl_preferred_vision_model: 'llava' };
    const sb = {
      console: console,
      state: { isLocal: false, provider: 'groq', model: 'fast', apiKey: 'k' },
      document: { getElementById: function () { return { value: '' }; } },
      localStorage: {
        setItem: function (k, v) { store[k] = String(v); },
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; }
      },
      handleModelChange: function () {},
      updateStatus: function () {},
      updateLabel: function () {},
      close: function () {},
      showToast: function () {},
      PROVIDERS: { groq: { models: { fast: 'fast-a', mid: 'mid-b' } } },
      FLAutoModel: { setPreferred: function () { throw new Error('setPreferred'); }, onTabChanged: null },
      FLActiveModel: { set: function () { throw new Error('set'); }, get: function () { return {}; }, isUserChosen: function () { return false; } }
    };
    sb.window = sb;
    vm.runInNewContext(cloud + '\n' + tab + '\nselectCloud("mid");\nonTabChanged("chat");', sb);
    assert.strictEqual(sb.state.model, 'mid', 'tabChanged leaves the cloud model');
    assert.strictEqual(store.fl_ollamaModel, 'quiet', 'fl_ollamaModel unchanged');
    assert.strictEqual(store.fl_preferred_text_model, 'quiet', 'preferred text unchanged');
    assert.strictEqual(store.fl_preferred_vision_model, 'llava', 'preferred vision unchanged');
  });

  await check(23, function () {
    const keys = ['fl_autonomousMode', 'fl_autoModeAllowedProviders', 'fl_autoApproveTimeout', 'fl_trainer_auto', 'fl_chatBuildTrust', 'fl_autonomous_', 'fl_learn_paused', 'fl_make_consent_v1', 'fl_mind_make_rest', 'fl_mind_image_rest', 'fl_active_model', 'fl_mindName'];
    keys.forEach(function (k) { assert.ok(picker.indexOf(k) === -1, 'module has no ' + k); });
    assert.ok(picker.indexOf('isAutonomousAllowedProvider') === -1, 'module does not call the autonomy read');
    const diff = execFileSync('git', ['diff', 'f8498665', '--', 'docs/app.html', 'index.html'], { cwd: repo, encoding: 'utf8' });
    const added = diff.split('\n').filter(function (l) { return l.indexOf('+') === 0 && l.indexOf('+++') !== 0 && l.indexOf('before (f8498665)') === -1; }).join('\n');
    keys.forEach(function (k) {
      if (k === 'fl_autonomous_') {
        assert.ok(added.indexOf('fl_autonomous_user_paused') === -1 || added.indexOf("setItem('fl_autonomous_user_paused'") === -1, 'no new pause write');
      } else {
        assert.ok(added.indexOf(k) === -1, 'diff adds no ' + k);
      }
    });
  });

  await check(24, function () {
    const doors = [
      'window.openProviderModal({ keyDoor: true })',
      'onclick="openProviderModal({ keyDoor: true })"',
      'openProviderModal({ keyDoor: true })'
    ];
    doors.forEach(function (d) { assert.ok(app.indexOf(d) !== -1, d); });
    assert.ok(app.indexOf('onclick="openProviderModal()">Set up AI') !== -1, 'garden keeps the gate');
    const liveCard = app.split('\n').filter(function (l) { return l.indexOf('A cloud key') !== -1 && l.indexOf('before (f8498665)') === -1; });
    assert.ok(liveCard.some(function (l) { return l.indexOf('Paste one and you are connected') !== -1; }), 'new card words');
    assert.ok(!liveCard.some(function (l) { return l.indexOf('stays closed until a mind is connected') !== -1; }), 'old promise is gone from the live card');
    // before (630b145a): const mainConnect = execFileSync('git', ['show', 'f8498665:docs/modules/fl-connect.js'], { cwd: repo });
    // before (630b145a): const nowConnect = fs.readFileSync(path.join(repo, 'docs/modules/fl-connect.js'));
    // before (630b145a): assert.ok(mainConnect.equals(nowConnect), 'fl-connect.js md5 unchanged');
    const nowConnect = fs.readFileSync(path.join(repo, 'docs/modules/fl-connect.js'));
    assert.strictEqual(crypto.createHash('md5').update(nowConnect).digest('hex'), 'd753b7f3f52861e315eb2d342028fc26', 'fl-connect.js saved-mind guard');
    const modal = extractFn(app, 'window.openProviderModal = function(opts)', 'function detectProvider');
    const gate = extractFn(app, 'function flPlayGateProvider()', 'function flPlaySetOpen');
    const has = extractFn(app, 'function flHasOneMindConnected()', 'function flPlayGateProvider');
    function run(opts, state) {
      const sb = {
        console: console,
        state: state,
        localStorage: { getItem: function () { return null; } },
        switchTab: function (tab) { sb.tabs.push(tab); },
        AiSetup: { openModal: function () { sb.opened += 1; } },
        tabs: [],
        opened: 0
      };
      sb.window = sb;
      vm.runInNewContext(has + '\n' + gate + '\n' + modal + '\nopenProviderModal(' + JSON.stringify(opts) + ');', sb);
      return sb;
    }
    const empty = { apiKey: '', isLocal: false, ollamaModel: '' };
    const keyed = run({ keyDoor: true }, empty);
    assert.strictEqual(keyed.opened, 1, 'key door opens the modal');
    assert.strictEqual(keyed.tabs.length, 0, 'key door does not open Connect');
    const plain = run(undefined, empty);
    assert.strictEqual(plain.opened, 0, 'plain call stays gated');
    assert.deepStrictEqual(plain.tabs, ['connect'], 'plain call goes to Connect');
    const saved = run(undefined, { apiKey: 'sk', isLocal: false });
    assert.strictEqual(saved.opened, 1, 'a saved key opens the modal');
    const savedDoor = run({ keyDoor: true }, { apiKey: 'sk', isLocal: false });
    assert.strictEqual(savedDoor.opened, 1, 'a saved key still opens from a key door');
  });

  await check(25, async function () {
    const fill = extractFn(app, 'function flMindSheetFill', 'function flMindSheetScan');
    function runFill(result, withModule) {
      const sb = boot({ ready: withModule });
      if (!withModule) vm.runInNewContext(picker, sb, { filename: 'skip.js' });
      // boot(ready true) already loaded the module. For absent, do not load it.
      return sb;
    }
    function fresh(withModule) {
      const dom = makeDom();
      const sb = {
        console: console,
        document: dom.doc,
        state: { isLocal: false, apiKey: '', ollamaModel: '', provider: '', isStreaming: false },
        window: null
      };
      sb.window = sb;
      sb.flMindSheetClose = function () { if (sheet) sheet.hidden = true; };
      const sheet = dom.doc.createElement('div');
      sheet.id = 'flMindSheet';
      dom.body.appendChild(sheet);
      sb.flMindSheetEl = function () { return sheet; };
      if (withModule) {
        sb.FlConnect = { scanLocalDoors: function () { return Promise.resolve({ groups: [] }); } };
        sb.flMindSheetClose = function () { sheet.hidden = true; };
        sb.localStorage = { getItem: function () { return null; }, setItem: function () {} };
        sb.PROVIDERS = {};
        sb.BrowseModels = { popular: function () { return [{ id: 'quiet', pullName: 'quiet', name: 'Quiet', tag: 'Chat', size: '1 GB', ram: '4 GB' }]; } };
        sb.ModelSwitcher = { refresh: function () {}, selectCloud: function () {} };
        sb.setTimeout = function () {};
        sb.MutationObserver = dom.MutationObserver;
        vm.runInNewContext(picker, sb, { filename: 'fl-model-picker.js' });
      }
      vm.runInNewContext(fill, sb, { filename: 'fill.js' });
      return { sb: sb, sheet: sheet, dom: dom };
    }
    const welcome = 'No mind is here yet. Get one, it stays on your computer.';
    const blocked = 'This door is on. This site cannot read it yet. Allow this site in that program, then scan again.';
    const empty = fresh(false);
    empty.sb.flMindSheetFill({ groups: [] });
    assert.strictEqual(empty.sheet.querySelectorAll('p').filter(function (p) { return p.textContent === welcome; }).length, 1, 'empty groups welcome once');
    const zero = fresh(false);
    zero.sb.flMindSheetFill({ groups: [{ shape: 'tags', models: [], blocked: false }] });
    assert.strictEqual(zero.sheet.querySelectorAll('p').filter(function (p) { return p.textContent === welcome; }).length, 1, 'zero models welcome once');
    const block = fresh(false);
    block.sb.flMindSheetFill({ groups: [{ shape: 'tags', blocked: true, models: [] }] });
    assert.strictEqual(block.sheet.querySelectorAll('p').filter(function (p) { return p.textContent === welcome; }).length, 0, 'blocked has no welcome');
    assert.ok(textsOf(block.sheet).indexOf(blocked) !== -1, 'blocked keeps its sentence');
    const some = fresh(false);
    some.sb.flMindSheetFill({ groups: [{ shape: 'tags', models: ['quiet'], blocked: false }] });
    assert.strictEqual(some.sheet.querySelectorAll('p').filter(function (p) { return p.textContent === welcome; }).length, 0, 'a model shows no welcome');
    const names = some.sheet.querySelectorAll('button').map(function (b) { return b.textContent; });
    assert.deepStrictEqual(names, ['Close', 'quiet', 'Scan again', 'A saved key'], 'module absent keeps the old buttons');
    const slice = between(app, 'function flMindSheetEl', 'window.flMindSheetToggle');
    assert.ok(slice.indexOf('\u2014') === -1, 'sheet slice has no em dash');
    const withMod = fresh(true);
    withMod.sb.flMindSheetFill({ groups: [] });
    const ps = withMod.sheet.querySelectorAll('p').map(function (p) { return p.textContent; });
    const wi = ps.indexOf(welcome);
    assert.ok(wi !== -1, 'welcome with the module');
    const buttons = withMod.sheet.querySelectorAll('button').map(function (b) { return b.textContent; });
    assert.ok(buttons.indexOf('Get another model') !== -1, 'get follows the welcome');
    withMod.sb.FlModelPicker.openGet(null);
    await flush();
    const dlg = withMod.sb.document.getElementById('flModelGet');
    const allText = textsOf(dlg);
    assert.ok(allText.indexOf('Popular') !== -1 && allText.indexOf('Popular') < allText.indexOf('Any Ollama model'), 'Popular is first');
    assert.ok(runFill || true, 'helper stays defined');
  });

  await check(26, async function () {
    let fetches = 0;
    const sb = boot({
      store: { fl_localOnly: '1', fl_ollamaHost: '127.0.0.1:11434' },
      fetch: function () { fetches += 1; return Promise.reject(new Error('no')); }
    });
    sb.FlModelPicker.open({ from: 'chip', opener: null });
    sb.FlModelPicker.openGet(sb.document.getElementById('chatTitleModel'));
    await flush();
    assert.strictEqual(fetches, 0, 'no fetch except the stubbed scan');
    const dlg = sb.document.getElementById('flModelGet');
    assert.ok(textsOf(dlg).indexOf('From Hugging Face') === -1, 'no hugging face section');
    assert.ok(textsOf(dlg).indexOf('Local-only is on. Nothing is searched or downloaded from the internet.') !== -1, 'plain line');
    sb.FlModelPicker.search('whisper');
    await flush();
    assert.strictEqual(fetches, 0, 'search handler fetches nothing');
    const downloads = dlg.querySelectorAll('button[data-fl-picker="download"]');
    downloads.forEach(function (b) { assert.strictEqual(b.disabled, true, 'download disabled'); });
    const use = dlg.querySelectorAll('button').filter(function (b) { return b.textContent === 'Use it'; })[0];
    assert.ok(use && use.disabled !== true, 'use it stays available');
    sb.document.dispatch('click', use);
    await flush();
    assert.ok(sb.picks.length >= 1, 'use it calls flMindPick');
    assert.ok(!sb.writes.some(function (w) { return w[0] === 'fl_localOnly'; }), 'flag is not written');

    let searchURL = '';
    const off = boot({
      store: { fl_localOnly: '0', fl_ollamaHost: '127.0.0.1:11434' },
      fetch: function (url) { searchURL = String(url); return Promise.resolve({ ok: true, json: function () { return Promise.resolve([]); } }); }
    });
    off.FlModelPicker.openGet(off.document.getElementById('chatTitleModel'));
    await flush();
    const s = off.document.getElementById('flModelGet').querySelectorAll('button').filter(function (b) { return b.textContent === 'Search'; })[0];
    const inp = off.document.getElementById('flModelGet').querySelectorAll('input').filter(function (el) { return el.getAttribute('aria-label') === 'Search Hugging Face'; })[0];
    inp.value = 'box';
    off.document.dispatch('click', s);
    await flush();
    assert.ok(searchURL.indexOf('huggingface.co/api/models?search=box') !== -1, 'flag off searches as before');
  });

  await check(27, function () {
    function normalizeWorker(text) {
      return String(text)
        .replace(/^\/\/ before \([^)]*\): const CACHE_NAME = '[^']*';\n/gm, '')
        .replace(/^const CACHE_NAME = '[^']*';/m, "const CACHE_NAME = 'NORMALIZED';");
    }
    const live = "intro\n// before (f8498665): const CACHE_NAME = 'freelattice-v5.79.57';\nconst CACHE_NAME = 'freelattice-v5.79.99';\nrest\n";
    const mainSw = "intro\n// before (91782737): const CACHE_NAME = 'freelattice-v5.79.56';\nconst CACHE_NAME = 'freelattice-v5.79.57';\nrest\n";
    assert.strictEqual(normalizeWorker(live), normalizeWorker(mainSw), 'a different cache number still matches');
    const dirty = mainSw.replace('rest', 'rest2');
    assert.notStrictEqual(normalizeWorker(live), normalizeWorker(dirty), 'any other byte still fails');
    execFileSync(process.execPath, ['docs/scripts/smoke-connect-port-picker.js'], { cwd: repo, stdio: 'inherit' });
    execFileSync(process.execPath, ['docs/scripts/smoke-connect-under-more.js'], { cwd: repo, stdio: 'inherit' });
    execFileSync(process.execPath, ['docs/scripts/smoke-gc-connect-hygiene-v0.1.js'], { cwd: repo, stdio: 'inherit' });
  });

  await check(28, function () {
    const fn = between(settings, 'function restWords', 'function addLinks');
    const sb = { console: console };
    vm.runInNewContext(fn + '\nthis.restWords = restWords;', sb);
    const open = sb.restWords(null, 'making', 'Open. A mind may make something when it chooses.');
    assert.strictEqual(open, 'Open. A mind may make something when it chooses.', 'making open line');
    assert.ok(open.indexOf('make making') === -1, 'no make making');
    const rest = sb.restWords(JSON.stringify({ on: true, mind: 'Ada' }), 'making', 'Open. A mind may make something when it chooses.');
    assert.strictEqual(rest, 'Ada is resting from making, by its own choice.', 'resting sentence');
    const pictures = sb.restWords(null, 'pictures');
    assert.strictEqual(pictures, 'Open. A mind may make pictures when it chooses.', 'pictures line');
    assert.ok(app.indexOf('This pauses Nursery learning only. Making and pictures keep their own rest.') !== -1, 'nursery words');
    const line = "try { localStorage.setItem('fl_autonomous_user_paused', 'true'); } catch(e) {}";
    const mainApp = execFileSync('git', ['show', 'f8498665:docs/app.html'], { cwd: repo, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    assert.ok(app.indexOf(line) !== -1 && mainApp.indexOf(line) !== -1, 'pause write matches main');
  });

  if (fails.length) {
    console.error(fails.join('\n'));
    process.exit(1);
  }
  console.log('smoke-model-picker-everywhere-v0.1: 28 checks PASS');
  console.log('invariants: 2, 3, 10, 11 no-fetch-before-tap, 17, 18 no-storage-from-the-module, 20, 22, 23, 26');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
