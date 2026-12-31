#!/usr/bin/env node
/* v-chat-polish-v0.1. Display polish for Chat. Reads no quiet room file. */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var repo = path.join(__dirname, '..', '..');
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

function makeDoc() {
  function find(n, sel) {
    var kids = n.children || [];
    var i;
    for (i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (sel.charAt(0) === '.' && String(c.className || '') === sel.slice(1)) return c;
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
          if (this.children.length) return this.children.map(function (c) { return c.textContent || ''; }).join('');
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

function loadReply() {
  var sandbox = { console: console, TextDecoder: TextDecoder, JSON: JSON, Date: Date };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('docs/modules/chat-reply-heal.js'), sandbox, { filename: 'chat-reply-heal.js' });
  return sandbox.FLChatReply;
}

var R = loadReply();
var doc = makeDoc();

function host() {
  var h = doc.createElement('div');
  return h;
}

function tagsOf(n) {
  var tags = [];
  walk(n, function (el) { tags.push(el.tag); });
  return tags;
}

function codes(n) {
  var out = [];
  walk(n, function (el) { if (el.tag === 'code') out.push(el); });
  return out;
}

// 1. Markdown around a FILE block. History string stays raw.
var raw = '# Title\n\n```js\n// FILE: garden.js\nvar x = 1;\n```\n\n- **item**\n';
var saved = raw;
var fileHost = host();
var savedCode = null;
R.paintFileReply(fileHost, raw, function (parent, block, displayCode) {
  var header = doc.createElement('div');
  header.textContent = '// FILE: ' + block.path;
  var pre = doc.createElement('pre');
  pre.textContent = displayCode;
  var btn = doc.createElement('button');
  btn.className = 'save-to-workspace-btn';
  btn.textContent = 'Save to Workspace';
  parent.appendChild(header);
  parent.appendChild(pre);
  parent.appendChild(btn);
  savedCode = block.code;
});
var fileTags = tagsOf(fileHost);
assert(fileTags.indexOf('h1') !== -1, 'FILE reply draws a heading');
assert(fileTags.indexOf('strong') !== -1, 'FILE reply draws bold');
assert(fileTags.indexOf('ul') !== -1, 'FILE reply draws the list');
assert(fileHost.textContent.indexOf('// FILE: garden.js') !== -1, 'FILE header stays');
assert(fileHost.textContent.indexOf('var x = 1') !== -1, 'FILE code stays visible');
assert(fileHost.textContent.indexOf('Save to Workspace') !== -1, 'Save to Workspace stays');
assert(fileHost.textContent.indexOf('```') === -1, 'fence lines around the FILE block are not shown');
assert(saved === raw, 'the reply string saved beside the render stays the raw text');
assert(savedCode && savedCode.indexOf('var x = 1') !== -1, 'the save payload still holds the code');
var outside = host();
var outsideShown = null;
R.paintFileReply(outside, '// FILE: garden.js\n```javascript\nvar y = 2;\n```\n', function (parent, block, displayCode) {
  var pre = doc.createElement('pre');
  pre.textContent = displayCode;
  parent.appendChild(pre);
  outsideShown = displayCode;
});
assert(outside.textContent.indexOf('```') === -1, 'an opening fence after FILE stays out of the file block');
assert(outsideShown && outsideShown.indexOf('var y = 2') !== -1, 'the file block keeps the code when the fence sits outside');
var app = read('docs/app.html');
assert(app.indexOf('FLChatReply.paintFileReply') !== -1, 'the page paints FILE replies through the safe renderer');
assert(app.indexOf("state.chatHistory.push({ role: 'assistant', content:") !== -1, 'history still stores the reply text');
assert(app.indexOf('pre.textContent = block.code;') !== -1, 'the plain FILE path still has its pre line');

// 2. Think tags inside code stay. A real think block still folds.
var explained = R.splitThink('Use `<think>` and `</think>` in a sentence.\n```\n<think>example</think>\n```\n');
assert(explained.answer.indexOf('<think>') !== -1 && explained.answer.indexOf('</think>') !== -1, 'inline code keeps the think tags');
assert(explained.answer.indexOf('<think>example</think>') !== -1, 'a fenced example keeps the think tags');
assert(explained.thoughts.indexOf('example') === -1, 'a fenced example is not a thought');
var sentence = host();
R.renderAssistant(sentence, 'Sure, here is an example of how the <think> and </think> tags might be used:\n```\n<think>example</think>\n```\n', '');
var sentenceAnswer = sentence.querySelector('.fl-reply-answer').textContent;
assert(sentenceAnswer.indexOf('<think>') !== -1 && sentenceAnswer.indexOf('example') !== -1, 'an explanation shows the tags and the example');
var sentenceThought = sentence.querySelector('details');
assert(!sentenceThought || sentenceThought.textContent.indexOf('example') === -1, 'the example does not sit in Thoughts');
var realThink = R.splitThink('<think>hidden plan</think>\nThe answer is here.');
assert(realThink.thoughts.indexOf('hidden plan') !== -1, 'a real think block still folds');
assert(realThink.answer.indexOf('hidden plan') === -1, 'a real think block leaves the answer');
var openThink = R.splitThink('Answer\n<think>still thinking');
assert(openThink.thoughts.indexOf('still thinking') !== -1 && openThink.answer.indexOf('still thinking') === -1, 'an unclosed real think still folds');

// 3. A fence that opens mid-line.
var mid = host();
R.renderAssistant(mid, '**Inline `code`**: ```python\nprint(1)\n```\n- item\n', '');
var midPre = mid.querySelector('pre');
assert(midPre && midPre.querySelector('code').textContent.indexOf('print(1)') !== -1, 'a mid-line fence opens a code block');
assert(tagsOf(mid).indexOf('ul') !== -1, 'the list after a mid-line fence stays a list');
assert(tagsOf(mid).indexOf('strong') !== -1 && tagsOf(mid).indexOf('code') !== -1, 'the words before the fence still render');
var sameLineRaw = '```python\nconst x = 42;```\n- next\n';
var sameLine = host();
R.renderAssistant(sameLine, sameLineRaw, '');
var samePre = sameLine.querySelector('pre');
assert(samePre && samePre.textContent.indexOf('const x = 42;') !== -1, 'a closing fence on the code line keeps the code');
assert(samePre && samePre.textContent.indexOf('```') === -1, 'a closing fence on the code line is not shown');
assert(sameLineRaw.indexOf('```') !== -1, 'the saved reply still holds the closing fence');
assert(tagsOf(sameLine).indexOf('ul') !== -1, 'the list after a same-line closing fence stays a list');
var oneFenceRaw = '```same line```\n- next\n';
var oneFence = host();
R.renderAssistant(oneFence, oneFenceRaw, '');
assert(oneFence.textContent.indexOf('same line') !== -1, 'a one-line fence keeps the code');
assert(oneFence.textContent.indexOf('```') === -1, 'a one-line fence does not show its closing backticks');
assert(oneFenceRaw.indexOf('```') !== -1, 'the saved one-line fence stays exact');
assert(tagsOf(oneFence).indexOf('ul') !== -1, 'the list after a one-line fence stays a list');
var onlyFence = host();
R.renderAssistant(onlyFence, '```\nstill code\n```\n', '');
assert(onlyFence.querySelector('pre') && onlyFence.querySelector('pre').textContent.indexOf('still code') !== -1, 'a line of only backticks still opens a code block');
assert(onlyFence.textContent.indexOf('```') === -1, 'a line of only backticks is not shown');

// 4. Bold may hold inline code. Three backticks are not an empty code.
var bold = host();
R.renderAssistant(bold, '**Inline `code`**', '');
var strong = bold.querySelector('strong');
assert(strong && strong.querySelector('code') && strong.querySelector('code').textContent === 'code', 'bold holds a code element');
assert(strong.textContent.indexOf('`') === -1, 'the backticks are not shown');
var ticks = host();
R.renderAssistant(ticks, 'see ``` please', '');
var emptyCode = false;
walk(ticks, function (el) { if (el.tag === 'code' && el.textContent === '') emptyCode = true; });
assert(!emptyCode, 'an inline ``` makes no empty code');
assert(ticks.textContent.indexOf('```') !== -1, 'the three backticks stay visible as text');

// 5. Blockquotes, and a markdown fence around a whole answer.
var quote = host();
R.renderAssistant(quote, '> quoted\n> second\n', '');
assert(quote.querySelector('blockquote') && quote.querySelector('blockquote').textContent.indexOf('quoted') !== -1, 'a quote line becomes a blockquote');
assert(quote.textContent.indexOf('> ') === -1, 'the quote marker is not shown raw');
var wrapped = host();
R.renderAssistant(wrapped, '```markdown\n# Title\n\n**bold**\n```\n', '');
assert(tagsOf(wrapped).indexOf('h1') !== -1 && tagsOf(wrapped).indexOf('strong') !== -1, 'a whole-answer markdown fence renders as Markdown');
assert(!wrapped.querySelector('pre'), 'a whole-answer markdown fence is not a code block');
var mdLang = host();
R.renderAssistant(mdLang, '```md\n*note*\n```', '');
assert(mdLang.querySelector('em') && !mdLang.querySelector('pre'), 'a whole-answer md fence renders as Markdown');
var partial = host();
R.renderAssistant(partial, 'before\n```markdown\n# Nope\n```\nafter\n', '');
assert(partial.querySelector('pre') && partial.querySelector('pre').textContent.indexOf('# Nope') !== -1, 'a markdown fence in the middle stays code');

// 6. Model text never becomes an element.
var nastySrc = '# Hi\n\nSee <img src=x onerror=alert(1)> and <script>alert(1)</script>\n\n> quoted <script>\n\n**bold `<img src=x>`**\n\n```\n<script>no</script>\n```\n';
var nasty = host();
R.renderAssistant(nasty, nastySrc, '');
var bad = [];
walk(nasty, function (el) {
  if (['pre', 'code', 'strong', 'em', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'details', 'summary', 'div', 'span', 'blockquote', 'button'].indexOf(el.tag) === -1) bad.push(el.tag);
});
assert(bad.length === 0, 'model text creates no element, saw ' + bad.join(','));
assert(nasty.textContent.indexOf('<script>') !== -1 && nasty.textContent.indexOf('<img') !== -1, 'tags stay literal text');
var heal = read('docs/modules/chat-reply-heal.js');
assert(heal.indexOf('innerHTML') === -1 && heal.indexOf('insertAdjacentHTML') === -1 && heal.indexOf('outerHTML') === -1, 'the renderer has no HTML injection');

// before (c29822f2): // 7. A connected status hides the found-a-mind banner and writes no dismiss flag.
// 7. A connected status hides the found-a-mind banner and the setup card, and writes no dismiss flag.
function classBag(start) {
  return {
    _on: start || {},
    contains: function (c) { return !!this._on[c]; },
    remove: function (c) { delete this._on[c]; },
    add: function (c) { this._on[c] = true; }
  };
}
var writes = [];
// before (c29822f2): var banner = { classList: { _on: { show: true }, contains: function (c) { return !!this._on[c]; }, remove: function (c) { delete this._on[c]; } } };
var banner = { classList: classBag({ show: true }) };
var setup = { classList: classBag({}), style: { display: '' } };
var badge = { textContent: '● qwen2.5 connected' };
var polishBox = {
  document: {
    getElementById: function (id) {
      if (id === 'ollamaSuggestBanner') return banner;
      if (id === 'ollamaStatusBadge') return badge;
      if (id === 'aiSetupBanner') return setup;
      if (id === 'chatMessages') return polishBox._box || null;
      return null;
    },
    activeElement: null
  },
  localStorage: { setItem: function (k) { writes.push(k); } },
  MutationObserver: function () { this.observe = function () {}; }
};
polishBox.window = polishBox;
vm.createContext(polishBox);
vm.runInContext(read('docs/modules/chat-polish.js'), polishBox, { filename: 'chat-polish.js' });
polishBox.FLChatPolish.hideFoundMind();
assert(!banner.classList.contains('show'), 'a connected status removes show from the banner');
assert(setup.classList.contains('fl-polish-setup-hide'), 'a connected status hides the setup card');
assert(writes.indexOf('fl_ollama_suggest_dismissed') === -1, 'hiding the banner does not write the dismiss flag');
assert(writes.length === 0, 'hiding the cards writes no storage');
badge.textContent = '● not detected';
banner.classList._on.show = true;
polishBox.FLChatPolish.hideFoundMind();
assert(banner.classList.contains('show'), 'not detected leaves the banner up');
assert(!setup.classList.contains('fl-polish-setup-hide'), 'before connect the setup card is not force-hidden');

// 8. Stylesheet placement.
var css = read('docs/css/chat-polish.css');
function activeCss(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '');
}
var liveCss = activeCss(css);
// before (c29822f2): assert(css.indexOf('.lw-toast') !== -1 && css.indexOf('bottom: calc(88px + 96px)') !== -1, 'the toast sits above the desktop composer');
// before (c29822f2): assert(phone.indexOf('.lw-toast') !== -1 && phone.indexOf('bottom: calc(64px + 250px') !== -1, 'the toast sits above the phone composer');
assert(liveCss.indexOf('top: 12px') === -1, 'the short screen does not pin the toast over the input');
assert(liveCss.indexOf('padding-left: 54px') === -1 && liveCss.indexOf('padding-right: 104px') === -1, 'the phone composer is not squeezed by side padding');
assert(liveCss.indexOf('fl-polish-setup-hide') !== -1, 'the setup card hides by a connected class');
assert(liveCss.indexOf('#ollamaStatusBadge') !== -1 && liveCss.indexOf('white-space: normal') !== -1, 'the connected pill can wrap on the phone');
var phone = css.split('@media (max-width: 600px)')[1] || '';
assert(phone.indexOf('#flRadioFab') !== -1 && phone.indexOf('#quickHelpBtn') !== -1 && phone.indexOf('#musicToggle') !== -1, 'the floating buttons are placed at phone width');
assert(phone.indexOf('#flChatPillRow') !== -1 && phone.indexOf('min-height: 44px') !== -1, 'the chips stay tappable outside the transcript');
assert(css.indexOf('.fl-reply-pre') !== -1 && css.indexOf('overflow-x: auto') !== -1 && css.indexOf('-webkit-overflow-scrolling: touch') !== -1, 'long code lines scroll inside the block');
assert(css.indexOf('max-height: max(28vh, calc(100dvh - 500px') !== -1, 'the phone transcript cap is above 28vh');
assert(app.indexOf('css/chat-polish.css') !== -1 && app.indexOf('modules/chat-polish.js') !== -1, 'the page loads the polish files');
assert(read('docs/app.html') === read('index.html'), 'twins are byte-identical');

// 9. Consent backoff and idle timers. The features stay.
assert(polishBox.FLChatPolish.consentDelay(0) === 8000, 'the first polls stay at 8s');
assert(polishBox.FLChatPolish.consentDelay(2) === 8000, 'two failures stay at 8s');
assert(polishBox.FLChatPolish.consentDelay(3) === 8000, 'the third failure is the first backoff step');
assert(polishBox.FLChatPolish.consentDelay(4) === 16000, 'the next failure waits 16s');
assert(polishBox.FLChatPolish.consentDelay(5) === 32000, 'the next failure waits 32s');
assert(polishBox.FLChatPolish.consentDelay(8) === 120000, 'backoff stops near 2 minutes');
assert(app.indexOf("FLAgentBridge.get('/share/consent')") !== -1, 'the consent probe stays');
assert(app.indexOf('verifyMindConsent') !== -1, 'verifyMindConsent stays');
assert(app.indexOf('window._flShareConsentTimer = setInterval(window._flShareConsentPoll, 8000)') !== -1, 'the consent timer stays');
assert(app.indexOf('document.hidden') !== -1 && app.indexOf('_flShareConsentWake') !== -1, 'the consent poll pauses while hidden and wakes for Mesh or Share');
var learn = read('docs/modules/learn-choice.js');
assert((learn.match(/root\.setInterval\(/g) || []).length >= 2, 'both learn-choice intervals stay');
assert(learn.indexOf('document.hidden') !== -1 && learn.indexOf('5000') !== -1, 'learn-choice slows when idle and pauses while hidden');
assert(learn.indexOf('hashchange') !== -1 && learn.indexOf('rePlacePill(400, true)') !== -1, 'scroll and hash hooks stay');
assert(learn.indexOf('setChatOff') !== -1, 'learn-choice still decides chat-off the same way');

// before (5747c486): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.69';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.69');
// before (5747c486): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.69';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.69');
// before (aab70106): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.70';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.70');
// before (aab70106): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.70';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.70');
// before (05b1c039): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.71';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.71');
// before (05b1c039): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.71';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.71');
// before (aaf897f5): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.72';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.72');
// before (aaf897f5): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.72';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.72');
// before (f01ed762): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.73';/m.test(read('sw.js')), 'root cache is freelattice-v5.79.73');
// before (f01ed762): assert(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.73';/m.test(read('docs/sw.js')), 'docs cache is freelattice-v5.79.73');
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

function toastHits(top, view, rect) {
  var width = view.toastW;
  var height = view.toastH;
  var left = Math.max(8, (view.vw - width) / 2);
  var toast = { left: left, right: left + width, top: top, bottom: top + height };
  return toast.left < rect.right && toast.right > rect.left && toast.top < rect.bottom && toast.bottom > rect.top;
}
function assertToastClear(name, view) {
  var top = polishBox.FLChatPolish.chooseToastTop(view);
  if (top == null) return;
  var i;
  for (i = 0; i < view.blocks.length; i++) {
    if (!view.blocks[i].hard) continue;
    assert(!toastHits(top, view, view.blocks[i].rect), name + ' toast stays off the composer');
  }
}
assertToastClear('1280', {
  vw: 1280, vh: 800, toastW: 220, toastH: 44,
  blocks: [
    { hard: true, rect: { left: 400, top: 560, right: 900, bottom: 611, width: 500, height: 51 } },
    { hard: true, rect: { left: 280, top: 498, right: 1000, bottom: 620, width: 720, height: 122 } }
  ]
});
assertToastClear('390x844', {
  vw: 390, vh: 844, toastW: 200, toastH: 44,
  blocks: [
    { hard: true, rect: { left: 12, top: 760, right: 370, bottom: 804, width: 358, height: 44 } },
    { hard: true, rect: { left: 0, top: 730, right: 390, bottom: 810, width: 390, height: 80 } }
  ]
});
assertToastClear('390x420', {
  vw: 390, vh: 420, toastW: 200, toastH: 44,
  blocks: [
    { hard: true, rect: { left: 8, top: 250, right: 380, bottom: 310, width: 372, height: 60 } },
    { hard: true, rect: { left: 0, top: 24, right: 390, bottom: 231, width: 390, height: 207 } }
  ]
});

var quietBox = { scrollTop: 0, scrollHeight: 900, clientHeight: 200 };
polishBox._flPolishUserLeft = false;
assert(polishBox.FLChatPolish.readingOlder(quietBox) === false, 'scrollTop 0 with no user scroll still follows the newest reply');
polishBox._flPolishUserLeft = true;
assert(polishBox.FLChatPolish.readingOlder(quietBox) === true, 'a real scroll up to older replies is left alone');
var brought = false;
var lastMsg = { scrollIntoView: function () { brought = true; } };
polishBox._box = {
  scrollTop: 0,
  scrollHeight: 400,
  clientHeight: 200,
  querySelectorAll: function () { return [lastMsg]; },
  lastElementChild: lastMsg
};
polishBox._flPolishUserLeft = false;
polishBox._flPolishReplyReady = true;
polishBox.FLChatPolish.revealReply();
assert(brought, 'the newest reply is brought into view on the phone');
assert(polishBox._box.scrollTop === 400, 'the phone transcript follows the newest reply');

function rectOf(top, left, bottom, right) {
  return { top: top, left: left, bottom: bottom, right: right, width: right - left, height: bottom - top };
}
function overlapsRect(a, b) {
  if (!a || !b || a.width <= 0 || b.width <= 0) return false;
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
function matchesSel(el, sel) {
  if (sel === '#chatMessages .chat-message') return el.cls === 'chat-message';
  if (sel === '#tab-chat .chat-input-row') return el.cls === 'chat-input-row';
  if (sel === '#tab-chat .status-bar') return el.cls === 'status-bar';
  if (sel === '[data-honest-just]') return !!(el._attr && el._attr['data-honest-just']);
  if (sel === '[data-honest-keep]') return !!(el.hasAttribute && el.hasAttribute('data-honest-keep'));
  if (sel === '[data-honest-meaning]') return !!(el.hasAttribute && el.hasAttribute('data-honest-meaning'));
  if (sel === '.fl-honest') return el.cls === 'fl-honest';
  if (sel === '.suggest-btn') return el.cls === 'suggest-btn';
  if (sel === 'header') return el.tag === 'header';
  if (sel.charAt(0) === '#') return el.id === sel.slice(1);
  return false;
}
function layEl(spec) {
  var el = {
    id: spec.id || '',
    cls: spec.cls || '',
    tag: spec.tag || '',
    style: {},
    _attr: spec.attr || {},
    _rect: spec.rect,
    getBoundingClientRect: function () {
      if (this.style.top !== undefined && this.style.top !== '') {
        var top = parseFloat(this.style.top);
        var left = parseFloat(this.style.left);
        return rectOf(top, left, top + 44, left + 44);
      }
      return this._rect;
    },
    getAttribute: function (k) { return this._attr[k] || null; },
    setAttribute: function (k, v) { this._attr[k] = v; },
    removeAttribute: function (k) { delete this._attr[k]; },
    hasAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this._attr, k); },
    classList: { contains: function () { return false; } }
  };
  return el;
}
function assertFabsClear(name, vw, vh, specs) {
  var nodes = specs.map(layEl);
  var buttons = nodes.filter(function (n) { return n.id === 'flRadioFab' || n.id === 'quickHelpBtn' || n.id === 'musicToggle'; });
  polishBox.innerWidth = vw;
  polishBox.innerHeight = vh;
  polishBox.matchMedia = function () { return { matches: vw <= 600 }; };
  polishBox.document.getElementById = function (id) {
    var i;
    for (i = 0; i < nodes.length; i++) if (nodes[i].id === id) return nodes[i];
    return null;
  };
  polishBox.document.querySelector = function (sel) {
    var found = polishBox.document.querySelectorAll(sel);
    return found[0] || null;
  };
  polishBox.document.querySelectorAll = function (sel) {
    return nodes.filter(function (n) { return matchesSel(n, sel); });
  };
  polishBox.FLChatPolish.placeFabs();
  var avoid = nodes.filter(function (n) {
    return n.id === 'sendBtn' || n.id === 'chatInput' || n.cls === 'chat-input-row' || n.cls === 'suggest-btn' || n.id === 'ollamaStatusBadge' || (n._attr && n._attr['data-honest-just']);
  });
  var i;
  var j;
  for (i = 0; i < buttons.length; i++) {
    var fab = buttons[i].getBoundingClientRect();
    assert(fab.width === 44 && fab.height === 44, name + ' floating button stays 44px');
    for (j = 0; j < avoid.length; j++) {
      assert(!overlapsRect(fab, avoid[j].getBoundingClientRect()), name + ' ' + buttons[i].id + ' stays off ' + (avoid[j].id || avoid[j].cls));
    }
  }
}
assertFabsClear('390x844 empty', 390, 844, [
  { id: 'flRadioFab', rect: rectOf(8, 8, 52, 52) },
  { id: 'quickHelpBtn', rect: rectOf(8, 56, 52, 100) },
  { id: 'musicToggle', rect: rectOf(8, 104, 52, 148) },
  { id: 'sendBtn', rect: rectOf(719, 281, 769, 376) },
  { id: 'chatInput', rect: rectOf(719, 14, 769, 182) },
  { cls: 'chat-input-row', rect: rectOf(637, 0, 780, 390) },
  { id: 'ollamaStatusBadge', rect: rectOf(826, 39, 870, 367) },
  { attr: { 'data-honest-just': '1' }, rect: rectOf(722, 196, 766, 265) },
  { attr: { 'data-honest-keep': '1' }, rect: rectOf(587, 15, 631, 232) }
]);
assertFabsClear('390x420 empty', 390, 420, [
  { id: 'flRadioFab', rect: rectOf(8, 8, 52, 52) },
  { id: 'quickHelpBtn', rect: rectOf(8, 56, 52, 100) },
  { id: 'musicToggle', rect: rectOf(8, 104, 52, 148) },
  { id: 'sendBtn', rect: rectOf(298, 281, 348, 376) },
  { id: 'chatInput', rect: rectOf(298, 14, 348, 182) },
  { cls: 'chat-input-row', rect: rectOf(216, 0, 359, 390) },
  { id: 'ollamaStatusBadge', rect: rectOf(160, 8, 210, 382) },
  { attr: { 'data-honest-just': '1' }, rect: rectOf(301, 196, 345, 265) }
]);
var replyRect = rectOf(128, 27, 208, 289);
var rowRect = rectOf(216, 0, 359, 390);
var inputRect = rectOf(298, 14, 348, 182);
var sendRect = rectOf(298, 281, 348, 376);
var keepRect = rectOf(28, 15, 72, 232);
var musicRect = rectOf(76, 282, 120, 326);
var shortTop = polishBox.FLChatPolish.chooseToastTop({
  vw: 390,
  vh: 420,
  toastW: 188,
  toastH: 44,
  hold: true,
  blocks: [
    { hard: true, rect: replyRect },
    { hard: true, rect: rowRect },
    { hard: true, rect: inputRect },
    { hard: true, rect: sendRect },
    { hard: true, rect: keepRect },
    { hard: true, rect: musicRect }
  ]
});
function toastMisses(top, rect) {
  if (top == null) return true;
  var left = Math.max(8, (390 - 188) / 2);
  var toast = rectOf(top, left, top + 44, left + 188);
  return !overlapsRect(toast, rect);
}
assert(toastMisses(shortTop, replyRect), '390x420 toast stays off the newest reply');
assert(toastMisses(shortTop, rowRect) && toastMisses(shortTop, inputRect) && toastMisses(shortTop, sendRect), '390x420 toast stays off the composer');
assert(toastMisses(shortTop, keepRect) && toastMisses(shortTop, musicRect), '390x420 toast stays off keep-on-device and the music button');

assertFabsClear('390x844 grow pill', 390, 844, [
  { id: 'flRadioFab', rect: rectOf(8, 8, 52, 52) },
  { id: 'quickHelpBtn', rect: rectOf(8, 56, 52, 100) },
  { id: 'musicToggle', rect: rectOf(8, 104, 52, 148) },
  { id: 'sendBtn', rect: rectOf(719, 281, 769, 376) },
  { id: 'chatInput', rect: rectOf(719, 14, 769, 182) },
  { cls: 'chat-input-row', rect: rectOf(637, 0, 780, 390) },
  { id: 'ollamaStatusBadge', rect: rectOf(826, 39, 870, 367) },
  { attr: { 'data-honest-just': '1' }, rect: rectOf(722, 196, 766, 265) },
  { cls: 'suggest-btn', rect: rectOf(560, 40, 620, 350) }
]);

function paintedToast(toast) {
  if (!toast || !toast.style || toast.style.visibility === 'hidden') return null;
  var rect = toast.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.right <= 0 || rect.bottom <= 0) return null;
  if (rect.left >= polishBox.innerWidth || rect.top >= polishBox.innerHeight) return null;
  return rect;
}
function assertPaintedClear(name, toast, band, reply) {
  var rect = paintedToast(toast);
  if (!rect) return;
  assert(!overlapsRect(rect, band), name + ' painted toast stays off the transcript');
  assert(!overlapsRect(rect, reply), name + ' painted toast stays off the newest reply');
}
function layToast() {
  return {
    id: 'lwToast',
    offsetWidth: 196,
    offsetHeight: 44,
    style: { visibility: 'hidden', left: '', top: '', bottom: '' },
    classList: { contains: function (c) { return c === 'show'; } },
    getBoundingClientRect: function () {
      var width = this.offsetWidth;
      var height = this.offsetHeight;
      var top = this.style.top ? parseFloat(this.style.top) : 0;
      var left = this.style.left === '-400px'
        ? -400 - width / 2
        : Math.max(8, ((polishBox.innerWidth || 390) - width) / 2);
      return rectOf(top, left, top + height, left + width);
    }
  };
}
function placeLater(name, bandTop, withSlot) {
  var band = rectOf(bandTop, 0, bandTop + 80, 390);
  var reply = rectOf(bandTop + 12, 27, bandTop + 68, 289);
  var older = rectOf(bandTop + 4, 27, bandTop + 20, 289);
  var row = withSlot ? rectOf(300, 0, 380, 390) : rectOf(0, 0, 420, 390);
  var toast = layToast();
  var nodes = [
    toast,
    { id: 'chatMessages', _rect: band, getBoundingClientRect: function () { return this._rect; }, style: {} },
    { id: 'chatInput', _rect: rectOf(320, 14, 364, 182), getBoundingClientRect: function () { return this._rect; }, style: {} },
    { cls: 'chat-input-row', _rect: row, getBoundingClientRect: function () { return this._rect; }, style: {} },
    { cls: 'chat-message', _rect: older, getBoundingClientRect: function () { return this._rect; }, style: {} },
    { cls: 'chat-message', _rect: reply, getBoundingClientRect: function () { return this._rect; }, style: {} }
  ];
  polishBox.innerWidth = 390;
  polishBox.innerHeight = 420;
  polishBox.document.getElementById = function (id) {
    var i;
    for (i = 0; i < nodes.length; i++) if (nodes[i].id === id) return nodes[i];
    return null;
  };
  polishBox.document.querySelector = function (sel) {
    var found = polishBox.document.querySelectorAll(sel);
    return found[0] || null;
  };
  polishBox.document.querySelectorAll = function (sel) {
    return nodes.filter(function (n) { return matchesSel(n, sel); });
  };
  polishBox.FLChatPolish.placeToast();
  assertPaintedClear(name, toast, band, reply);
  if (withSlot) {
    assert(paintedToast(toast), name + ' shows the toast when a clear slot exists');
  } else {
    // before (b8ab1e10): assert(!paintedToast(toast), name + ' keeps the toast parked when the transcript fills the screen');
    assert(paintedToast(toast), name + ' shows the toast inline when the transcript fills the screen');
    assert(toast.style.left !== '-400px', name + ' does not park the toast off screen');
    assert(toast.parentNode == null, name + ' leaves #lwToast where it was');
  }
}
placeLater('390x420 later turn', 128, true);
var scrollTops = [128, 96, 160, 40, 200, 128];
var s;
for (s = 0; s < scrollTops.length; s++) placeLater('390x420 scroll ' + scrollTops[s], scrollTops[s], true);
placeLater('390x420 no slot', 128, false);

if (failed) {
  console.error(failed + ' failed');
  process.exit(1);
}
console.log('SMOKE_OK chat polish v0.1');
