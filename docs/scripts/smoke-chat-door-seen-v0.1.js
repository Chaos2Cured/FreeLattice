#!/usr/bin/env node
// File-only smoke: the Yes door is announced, the wait line names it, and Send scrolls that line.
// No browser layout. The box at 390 and 1280 is not measured here.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repo = path.join(__dirname, '..', '..');
function read(rel) { return fs.readFileSync(path.join(repo, rel), 'utf8'); }
const app = read('docs/app.html');
const waitSrc = read('docs/modules/chat-wait.js');
const live = function (src) {
  return src.split('\n').filter(function (line) { return line.indexOf('before (') === -1; }).join('\n');
};
const appLive = live(app);
const waitLive = live(waitSrc);

assert.ok(appLive.indexOf('<div class="chat-messages" id="chatMessages" aria-live="polite">') !== -1, 'chat messages are polite live');
assert.ok(appLive.indexOf('id="fl-connect-play-panel" hidden role="region" aria-label="Connect Play lab" aria-live="polite"') !== -1, 'the door steps are polite live');
assert.ok(appLive.indexOf("source !== 'auto' && panel.scrollIntoView") !== -1, 'a person tap scrolls the door');
assert.ok(appLive.indexOf("panel.scrollIntoView({ block: 'center', behavior: playMotion })") !== -1, 'the door scroll is instant');
assert.ok(/@media \(max-width: 480px\) \{\s*#fl-connect-play-panel \{\s*scroll-margin-bottom: 168px;/.test(appLive), 'narrow screens keep the door above the composer');
// before (d4e28ded): assert.ok(/@media \(max-width: 480px\) \{\s*\.fl-ollama-toast\.fl-toast-show \{\s*bottom: 168px;/.test(appLive), 'a shown toast sits above the composer');
assert.ok(/@media \(max-width: 480px\) \{\s*\.fl-ollama-toast\.fl-toast-show \{\s*top: 12px;\s*bottom: auto;/.test(appLive), 'a shown toast sits at the top on a narrow screen');
assert.ok(/setTimeout\(function \(\) \{\s*if \(toast\.classList\.contains\('fl-toast-show'\)\) dismissToast\(\);\s*\}, 8000\);/.test(appLive), 'the toast dismisses itself and does not connect');
assert.ok(appLive.indexOf("if (source !== 'auto')") !== -1 && appLive.indexOf('FlOnboarding.dismissToast') !== -1, 'a tap on the door dismisses the toast');
assert.ok(appLive.indexOf('opacity: 0;') !== -1, 'a hidden toast stays hidden');
assert.ok(appLive.indexOf('Tap Yes once more to talk with it.') !== -1, 'one mind says there is a second Yes');
assert.ok(appLive.indexOf('Not connected. Open Chat and tap \\uD83C\\uDF3F Connect') !== -1, 'Settings names the Chat door');
assert.ok(appLive.indexOf('set up in Chat tab') === -1, 'Settings no longer sends the person in a circle');

assert.ok(waitLive.indexOf('in Settings') === -1, 'the wait line no longer says Settings');
assert.ok(waitLive.indexOf("flOpenConnectPlay('door')") !== -1, 'Connect a mind opens the door');
assert.ok(waitLive.indexOf("waiting: 'Waiting for a mind. Tap \\uD83C\\uDF3F Connect below and I will answer this.'") !== -1, 'the wait line names Connect');
assert.ok(waitLive.indexOf("connect: 'Connect a mind'") !== -1, 'the button label stays');
assert.ok(waitLive.indexOf('note.scrollIntoView({ block: \'center\', behavior: waitMotion })') !== -1, 'Send scrolls the wait line');
assert.ok(waitSrc.indexOf('removeItem') === -1 && waitSrc.indexOf('.clear(') === -1, 'the wait module does not clear storage');

function boot(reduced) {
  const scrolls = [];
  const clicks = [];
  function node() {
    const el = {
      children: [],
      style: {},
      listeners: [],
      className: '',
      textContent: '',
      type: '',
      appendChild: function (child) { this.children.push(child); return child; },
      addEventListener: function (type, fn) { this.listeners.push({ type: type, fn: fn }); }
    };
    el.scrollIntoView = function (opts) { scrolls.push(opts); };
    return el;
  }
  const chat = node();
  const input = { value: 'hello' };
  const ctx = {
    document: { createElement: function () { return node(); }, getElementById: function () { return chat; } },
    matchMedia: function () { return { matches: reduced }; },
    flOpenConnectPlay: function (source) { clicks.push(source); },
    state: { chatHistory: [] },
    localStorage: {
      getItem: function () { return '[]'; },
      setItem: function () {}
    },
    scrolls: scrolls,
    clicks: clicks,
    chat: chat,
    input: input
  };
  vm.createContext(ctx);
  vm.runInContext(waitSrc, ctx);
  return ctx;
}

const plain = boot(false);
const held = plain.FLChatWait.hold('hello', { document: plain.document, chat: plain.chat, state: plain.state, storage: plain.localStorage, input: plain.input, nowatch: true });
assert.strictEqual(held.ok, true);
assert.strictEqual(plain.FLChatWait.WORDS.waiting.indexOf('Waiting for a mind'), 0);
assert.strictEqual(plain.scrolls.length, 1);
assert.strictEqual(plain.scrolls[0].block, 'center');
assert.strictEqual(plain.scrolls[0].behavior, 'auto');
const btn = plain.chat.children.filter(function (n) { return n.textContent === 'Connect a mind'; })[0];
assert.ok(btn && btn.style.minHeight === '44px');
btn.listeners[0].fn();
assert.strictEqual(plain.clicks.length, 1);
assert.strictEqual(plain.clicks[0], 'door');

const quiet = boot(true);
quiet.FLChatWait.hold('hello', { document: quiet.document, chat: quiet.chat, state: quiet.state, storage: quiet.localStorage, input: quiet.input, nowatch: true });
assert.strictEqual(quiet.scrolls[0].block, 'center');
assert.strictEqual(quiet.scrolls[0].behavior, 'auto');

console.log('SMOKE_OK chat-door-seen v0.1');
