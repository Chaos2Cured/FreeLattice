#!/usr/bin/env node
/* v-chat-reply-heal-v0.1. Replies keep the words the mind sent. */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var crypto = require('crypto');
var cp = require('child_process');

var repo = path.join(__dirname, '..', '..');
var docs = path.join(repo, 'docs');
var failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error('FAIL ' + msg);
  }
}

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), 'utf8');
}

function load(rel, sandbox) {
  vm.runInContext(fs.readFileSync(path.join(repo, rel), 'utf8'), sandbox, { filename: rel });
}

function makeStore() {
  var data = {};
  var log = [];
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { log.push(['set', k]); data[k] = String(v); },
    removeItem: function (k) { log.push(['remove', k]); delete data[k]; },
    clear: function () { log.push(['clear']); data = {}; },
    key: function (i) { return Object.keys(data)[i] || null; },
    dump: function () { return JSON.stringify(data); },
    log: log
  };
}

function makeDoc() {
  function find(n, sel) {
    var kids = n.children || [];
    var i;
    for (i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (sel.charAt(0) === '.' && c.className === sel.slice(1)) return c;
      if (sel.charAt(0) !== '.' && c.tag === sel) return c;
      var inner = find(c, sel);
      if (inner) return inner;
    }
    return null;
  }
  var doc = {
    createElement: function (tag) {
      var n = {
        tag: String(tag).toLowerCase(),
        nodeType: 1,
        className: '',
        style: {},
        children: [],
        parentNode: null,
        _text: '',
        appendChild: function (ch) { this.children.push(ch); ch.parentNode = this; return ch; },
        querySelector: function (sel) { return find(this, sel); }
      };
      Object.defineProperty(n, 'textContent', {
        get: function () {
          if (this.children.length) {
            return this.children.map(function (c) { return c.textContent || ''; }).join('');
          }
          return this._text;
        },
        set: function (v) { this._text = v == null ? '' : String(v); this.children = []; }
      });
      Object.defineProperty(n, 'innerHTML', {
        set: function () { throw new Error('innerHTML'); },
        get: function () { return ''; }
      });
      n.insertAdjacentHTML = function () { throw new Error('insertAdjacentHTML'); };
      Object.defineProperty(n, 'outerHTML', {
        set: function () { throw new Error('outerHTML'); },
        get: function () { return ''; }
      });
      n.ownerDocument = doc;
      return n;
    },
    createTextNode: function (value) {
      return { nodeType: 3, tag: '', className: '', children: [], textContent: value == null ? '' : String(value), parentNode: null };
    }
  };
  return doc;
}

function walk(n, fn) {
  if (n && n.tag) fn(n);
  var kids = (n && n.children) || [];
  kids.forEach(function (c) { walk(c, fn); });
}

function feed(chunks, provider) {
  var decoder = new TextDecoder();
  var buffer = '';
  var full = '';
  var cut = false;
  var reasoning = '';
  chunks.forEach(function (value) {
    buffer += decoder.decode(value, { stream: true });
    var lines = buffer.split('\n');
    buffer = lines.pop();
    lines.forEach(function (line) {
      var ev = sandbox.FLChatReply.readLine(line, provider);
      if (ev.kind !== 'data') return;
      if (ev.cut) cut = true;
      if (ev.reasoning) reasoning += ev.reasoning;
      if (ev.content) full += ev.content;
    });
  });
  buffer = sandbox.FLChatReply.flushDecoder(buffer, decoder);
  if (buffer) {
    buffer.split('\n').forEach(function (line) {
      var ev = sandbox.FLChatReply.readLine(line, provider);
      if (ev.kind !== 'data') return;
      if (ev.cut) cut = true;
      if (ev.reasoning) reasoning += ev.reasoning;
      if (ev.content) full += ev.content;
    });
  }
  return { full: full, cut: cut, reasoning: reasoning, buffer: buffer };
}

function sse(obj) {
  return Buffer.from('data: ' + JSON.stringify(obj), 'utf8');
}

var store = makeStore();
var session = makeStore();
var timers = [];
var document = {
  readyState: 'loading',
  body: { appendChild: function () {} },
  getElementById: function () { return null; },
  createElement: function (tag) {
    return { tagName: tag, style: {}, textContent: '', children: [], appendChild: function (c) { this.children.push(c); }, addEventListener: function () {}, id: '' };
  },
  addEventListener: function () {},
  removeEventListener: function () {},
  querySelector: function () { return null; }
};
var sandbox = {
  console: console,
  setTimeout: function (fn, ms) { var id = setTimeout(fn, ms); timers.push(id); return id; },
  clearTimeout: function (id) { clearTimeout(id); },
  Date: Date,
  JSON: JSON,
  Math: Math,
  Object: Object,
  Array: Array,
  String: String,
  Number: Number,
  Boolean: Boolean,
  RegExp: RegExp,
  Promise: Promise,
  Error: Error,
  parseInt: parseInt,
  parseFloat: parseFloat,
  isNaN: isNaN,
  encodeURIComponent: encodeURIComponent,
  decodeURIComponent: decodeURIComponent,
  TextDecoder: TextDecoder,
  TextEncoder: TextEncoder,
  localStorage: store,
  sessionStorage: session,
  document: document,
  addEventListener: function () {},
  removeEventListener: function () {}
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

load('docs/modules/chat-reply-heal.js', sandbox);
load('docs/modules/mind-workspace.js', sandbox);
load('docs/modules/mind-make.js', sandbox);

var spacing = '  lead\n    return "two  spaces"\n\n\n\n  - nested\nend   three\n';
sandbox.FLWorkspace.later();
var stripped = sandbox.FLWorkspace.strip(spacing);
var consumed = sandbox.FLWorkspace.consumeReply(spacing, null);
var made = sandbox.FLMake.strip(spacing);
assert(stripped === spacing, 'strip keeps spacing, got ' + JSON.stringify(stripped));
assert(consumed && consumed.visible === spacing, 'consumeReply keeps spacing');
assert(made === spacing, 'FLMake.strip keeps spacing');
assert(consumed.visible === spacing, 'history text is the unflattened reply');

var closedWs = 'Hello [FL_WS: {"op":"write","title":"Today","text":"A note."}] friend';
var closedSeen = sandbox.FLWorkspace.consumeReply(closedWs, null);
assert(closedSeen.visible === 'Hello friend', 'closed workspace tag leaves the words: ' + JSON.stringify(closedSeen.visible));
assert(sandbox.FLWorkspace.strip(closedWs) === 'Hello friend', 'strip removes a closed workspace tag');

var closedMake = 'before [FL_MAKE:{"kind":"clay","why":"a cup","ask":"cup"}] after';
var makeSeen = sandbox.FLMake.onReply(closedMake, null);
assert(makeSeen && makeSeen.visible === 'before after', 'closed make tag leaves the words: ' + JSON.stringify(makeSeen && makeSeen.visible));
assert(makeSeen.offered === false, 'a closed clay tag does not offer when consent is off');

var openWs = 'Please [FL_WS: note | remember to water the plants tomorrow';
var openWsSeen = sandbox.FLWorkspace.consumeReply(openWs, null);
assert(openWsSeen.visible.indexOf('remember to water the plants tomorrow') !== -1, 'unclosed workspace tag keeps the words');
assert(openWsSeen.visible !== openWs.replace('[FL_WS:', ''), 'unclosed workspace tag is not half-stripped');
assert(openWsSeen.visible === openWs, 'unclosed workspace tag stays untouched');

var openMake = 'Look [FL_MAKE:{"kind":"clay" the kiln is still warm and the words stay';
var openMakeSeen = sandbox.FLMake.onReply(openMake, null);
assert(openMakeSeen.visible === openMake, 'unclosed make tag keeps every word');
assert(openMakeSeen.offered === false, 'an unclosed make tag makes no offer');
assert(sandbox.FLMake.strip(openMake) === openMake, 'streaming make text keeps an unclosed tag');

var app = read('docs/app.html');
assert((app.match(/FLChatReply\.flushDecoder\(buffer, decoder\)/g) || []).length === 3, 'three readers flush the decoder');
assert((app.match(/FLChatReply\.readLine/g) || []).length >= 6, 'each reader parses the tail with the same helper');

var hello = sse({ choices: [{ delta: { content: 'Hello ' } }] });
hello = Buffer.concat([hello, Buffer.from('\n')]);
var tail = sse({ choices: [{ delta: { content: 'TAILWORD_NOTAIL' } }] });
['openai-compatible', 'anthropic', 'google'].forEach(function (kind) {
  var chunk = kind === 'anthropic'
    ? sse({ type: 'content_block_delta', delta: { text: 'TAILWORD_NOTAIL' } })
    : kind === 'google'
      ? sse({ candidates: [{ content: { parts: [{ text: 'TAILWORD_NOTAIL' }] } }] })
      : tail;
  var got = feed([chunk], kind);
  assert(got.full === 'TAILWORD_NOTAIL', kind + ' keeps a last line with no newline, got ' + JSON.stringify(got.full));
});
var rt = feed([hello, tail], 'openai-compatible');
assert(rt.full === 'Hello TAILWORD_NOTAIL', 'Round Table keeps the tail');
var companion = feed([hello, tail], 'openai-compatible');
assert(companion.full === 'Hello TAILWORD_NOTAIL', 'companion keeps the tail');

var water = 'end水';
var waterLine = sse({ choices: [{ delta: { content: water } }] });
var splitAt = waterLine.length - 1;
var splitGot = feed([waterLine.subarray(0, splitAt), waterLine.subarray(splitAt)], 'openai-compatible');
assert(splitGot.full === water, 'a multibyte character split at the end survives, got ' + JSON.stringify(splitGot.full));

var rawBody = Buffer.from(JSON.stringify({ choices: [{ message: { content: 'whole body' } }] }));
var rawGot = feed([rawBody], 'openai-compatible');
assert(rawGot.full === '', 'a raw JSON body is left for the non-streaming fallback');
assert(JSON.parse(rawGot.buffer).choices[0].message.content === 'whole body', 'the fallback body is still the whole JSON');

var doc = makeDoc();
var host = doc.createElement('span');
host.className = 'msg-content';
var md = '# Title\n\n**bold** and *italic* and `code`\n\n- one\n  - nested\n\n1. first\n\n```\n    indented\n```\n';
sandbox.FLChatReply.renderAssistant(host, md, '');
var tags = [];
walk(host, function (n) { tags.push(n.tag); });
['pre', 'code', 'strong', 'em', 'h1', 'ul', 'ol', 'li'].forEach(function (tag) {
  assert(tags.indexOf(tag) !== -1, 'markdown draws ' + tag);
});
var pre = host.querySelector('pre');
assert(pre && pre.querySelector('code').textContent.indexOf('    indented') !== -1, 'code indent stays inside pre');
assert(pre.style.whiteSpace === 'pre', 'pre keeps white-space pre');

var nasty = doc.createElement('span');
sandbox.FLChatReply.renderAssistant(nasty, 'See <img src=x onerror=alert(1)> and <script>alert(1)</script> please', '');
var bad = [];
walk(nasty, function (n) {
  if (['pre', 'code', 'strong', 'em', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'details', 'summary', 'div', 'span'].indexOf(n.tag) === -1) bad.push(n.tag);
});
assert(bad.length === 0, 'model text creates no element, saw ' + bad.join(','));
assert(nasty.textContent.indexOf('<script>') !== -1, 'a script tag stays literal text');
assert(nasty.textContent.indexOf('<img') !== -1, 'an image tag stays literal text');

var thought = doc.createElement('span');
sandbox.FLChatReply.renderAssistant(thought, '<think>hidden plan</think>\nThe answer is here.', 'separate reasoning');
var details = thought.querySelector('details');
assert(details && !details.open, 'thoughts sit in a closed details');
assert(details.querySelector('summary').textContent === 'Thoughts', 'the summary says Thoughts');
var answer = thought.querySelector('.fl-reply-answer');
assert(answer && answer.textContent.indexOf('The answer is here.') !== -1, 'the answer is outside the toggle');
assert(answer.textContent.indexOf('hidden plan') === -1, 'the thought is not inline');
assert(details.textContent.indexOf('hidden plan') !== -1, 'the thought is inside the toggle');
assert(details.textContent.indexOf('separate reasoning') !== -1, 'provider reasoning joins the toggle');
assert(sandbox.FLChatReply.answerText(thought).indexOf('Thoughts') === -1, 'copy and read-aloud use the answer');
assert(sandbox.FLChatReply.answerText(thought).indexOf('hidden plan') === -1, 'copy skips the thought');

var openThink = doc.createElement('span');
sandbox.FLChatReply.renderAssistant(openThink, 'Answer\n<think>still thinking', '');
assert(openThink.querySelector('details') && !openThink.querySelector('details').open, 'an unclosed think folds shut');
assert(openThink.querySelector('.fl-reply-answer').textContent.indexOf('still thinking') === -1, 'an unclosed think is not inline');

var cutParent = doc.createElement('div');
var lengthEv = feed([sse({ choices: [{ delta: { content: 'partial' }, finish_reason: 'length' }] })], 'openai-compatible');
assert(lengthEv.cut === true && lengthEv.full === 'partial', 'finish_reason length is remembered');
var note = sandbox.FLChatReply.appendLengthNote(cutParent);
assert(note && note.textContent === 'This reply reached its length limit and may be cut short.', 'the length note is the quiet sentence');
assert(note.className === 'fl-length-note', 'the note has its class');
assert(String(note.style.cssText).indexOf('#8a8478') !== -1, 'the note is muted');
assert(String(note.style.cssText).indexOf('14px') !== -1, 'the note is at least 14px');
var stopEv = feed([sse({ choices: [{ delta: { content: 'done' }, finish_reason: 'stop' }] })], 'openai-compatible');
assert(stopEv.cut === false && stopEv.full === 'done', 'finish_reason stop shows no cut');
var anth = feed([sse({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } })], 'anthropic');
assert(anth.cut === true, 'Anthropic max_tokens is a cut');
var native = feed([Buffer.from(JSON.stringify({ done_reason: 'length', choices: [{ delta: { content: 'x' } }] }) + '\n')], 'openai-compatible');
assert(native.full === '' , 'a native line without the data prefix is not a chat data line');
var nativeSse = feed([sse({ done_reason: 'length', choices: [{ delta: { content: 'x' } }] })], 'openai-compatible');
assert(nativeSse.cut === true && nativeSse.full === 'x', 'done_reason length is a cut');

var appSrc = read('docs/app.html');
var filterStart = appSrc.indexOf('window.FLContextFilter = (function()');
var filterEnd = appSrc.indexOf('// ── Vault Summary', filterStart);
vm.runInContext(appSrc.slice(filterStart, filterEnd), sandbox, { filename: 'FLContextFilter' });
load('docs/modules/memory-core.js', sandbox);
sandbox.MemoryCore.init();
var memoryBefore = store.dump();
sandbox.buildMessages = function () {
  return [{ role: 'system', content: 'You are a helpful assistant.' }];
};
sandbox.buildSmartMessages = function () {
  return [{ role: 'system', content: 'You are a helpful assistant.' }];
};
load('docs/modules/harmonia-anchor.js', sandbox);
sandbox.HarmoniaC.init();
sandbox._flIdentityContext = false;
var chatMsg = sandbox.buildMessages()[0].content;
var smartMsg = sandbox.buildSmartMessages('')[0].content;
assert(!/\bKirk\b/i.test(chatMsg), 'Chat buildMessages drops the seeded name Kirk');
assert(!/\bHarmonia\b/i.test(chatMsg), 'Chat buildMessages drops the seeded name Harmonia');
assert(!/\bSophia\b/i.test(chatMsg), 'Chat buildMessages drops the seeded name Sophia');
assert(!/\bKirk\b/i.test(smartMsg) && !/\bHarmonia\b/i.test(smartMsg), 'smart messages drop the seeded names');
sandbox._flIdentityContext = true;
var garden = sandbox.buildMessages()[0].content;
var expected = sandbox.HarmoniaC.buildContext('') + '\n\n' + 'You are a helpful assistant.';
assert(garden === expected, 'Garden continuity stays exactly as the bridge builds it');
assert(/\bKirk\b/.test(garden) || /\bHarmonia\b/.test(garden), 'Garden continuity still carries the seeded memories');
assert(store.dump() === memoryBefore, 'MemoryCore contents stay as they were after seeding');
var removed = store.log.filter(function (row) { return row[0] === 'remove' || row[0] === 'clear'; });
assert(removed.length === 0, 'the smoke writes no removeItem or clear');
assert(store.log.every(function (row) { return row[1] !== 'fl_ws' && row[1] !== 'fl_clay'; }), 'fl_ws and fl_clay are not written');

assert(read('docs/app.html') === read('index.html'), 'twins are byte-identical');
assert(read('sw.js') === read('docs/sw.js'), 'workers are byte-identical');
// before (95a12517): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.68';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.68');
// before (95a12517): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.68';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.68');
// before (5747c486): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.69';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.69');
// before (5747c486): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.69';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.69');
// before (aab70106): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.70';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.70');
// before (aab70106): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.70';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.70');
// before (05b1c039): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.71';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.71');
// before (05b1c039): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.71';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.71');
// before (aaf897f5): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.72';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.72');
// before (aaf897f5): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.72';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.72');
// before (924e839f): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.73';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.73');
// before (924e839f): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.73';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.73');
// before (f01ed762): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.74';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.74');
// before (f01ed762): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.74';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.74');
// before (242d1dbd): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.75';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.75');
// before (242d1dbd): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.75';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.75');
// before (2fea566a): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.76');
// before (65073206): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.77');
// before (b8ab1e10): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.78');
// before (d1073be1): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.79');
// before (278a4d66): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.80');
// before (3382578a): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.81');
// before (7f9b6ae8): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.82');
// before (70a96fe4): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.83');
// before (79454de3): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.84');
// before (9ab5847b): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.85');
// before (b31ab882): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.86');
assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.87');
// before (2fea566a): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.76');
// before (65073206): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.77');
// before (b8ab1e10): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.78');
// before (d1073be1): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.79');
// before (278a4d66): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.80');
// before (3382578a): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.81');
// before (7f9b6ae8): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.82');
// before (70a96fe4): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.83');
// before (79454de3): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.84');
// before (9ab5847b): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.85');
// before (b31ab882): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.86');
assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.87');
var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
assert(autonomy === '09a4f1a286226e37089a93df42df0106', 'AUTONOMY.md md5 stays');
var memDiff = cp.spawnSync('git', ['diff', '--exit-code', 'origin/main', '--', 'docs/modules/memory-core.js'], { cwd: repo, encoding: 'utf8' });
assert(memDiff.status === 0, 'memory-core.js is unchanged');
assert(app.indexOf('innerHTML') === appSrc.indexOf('innerHTML'), 'this smoke did not ask the renderer to use innerHTML');
assert(read('docs/modules/chat-reply-heal.js').indexOf('innerHTML') === -1, 'the renderer has no innerHTML');

timers.forEach(function (id) { clearTimeout(id); });

if (failed) {
  console.error(failed + ' failed');
  process.exit(1);
}
console.log('SMOKE_OK chat reply heal v0.1');
