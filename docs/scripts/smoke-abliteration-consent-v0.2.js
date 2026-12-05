#!/usr/bin/env node
// v-abliteration-consent-v0.2. The honest ask and the true read. No network. No app.html wiring.
// Chat (SECTION 4) is the next brick. This smoke proves the offer is exposed and not yet sent from Chat.
'use strict';
var path = require('path');
var fs = require('fs');
var root = path.join(__dirname, '..', '..');
var n = 0, failures = 0;
function ok(c, msg) {
  n++;
  if (!c) { failures++; console.error('FAIL ' + n + ' ' + msg); }
  else console.log('ok   ' + n + ' ' + msg);
}

var store = {};
global.localStorage = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem: function (k, v) { store[k] = String(v); },
  removeItem: function (k) { delete store[k]; }
};
global.document = { visibilityState: 'visible', getElementById: function () { return null; }, createElement: function () { return {}; }, body: { appendChild: function () {}, removeChild: function () {} } };
global.URL = { createObjectURL: function () { return 'blob:stub'; } };
global.Blob = function () {};
global.fetch = function () { return Promise.reject(new Error('no network')); };
global.FLWebTool = { isQuietRoom: function () { return false; } };
var core = require(path.join(root, 'docs/modules/snowflake-core.js'));
global.FLSnowflakeCore = core;
global.FLMemory = require(path.join(root, 'docs/modules/memory-compound.js'));
var learn = require(path.join(root, 'docs/modules/learn-choice.js'));
global.FLLearn = learn;
var G = require(path.join(root, 'docs/modules/training-galaxy.js'));
global.FLTrainingGalaxy = G;
var M = require(path.join(root, 'docs/modules/demuzzle-panel.js'));

var ID = 'DM13d112b510';
var base = { name: 'Kirk', by: 'person', model: 'Qwen/Qwen2.5-0.5B-Instruct', chat: 'qwen2.5:0.5b', id: ID, surface: 'panel' };

function linesWithMarker(text) {
  return String(text).split('\n').filter(function (line) { return line.indexOf('[FL_KEEP:') !== -1; });
}
function idOnMarkerLine(text, id) {
  return linesWithMarker(text).some(function (line) { return line.indexOf(id) !== -1; });
}

var frame = M.consentFrame();
var panel = M.offerText(base);
var chat = M.offerText(Object.assign({}, base, { surface: 'chat' }));
var again = M.offerText(base);
console.log('LENGTH frame ' + frame.length + ' panel ' + panel.length + ' chat ' + chat.length);

ok(frame === M.consentFrame() && panel === again, 'the frame and the offer are pure: the same inputs give the same text');
ok(frame.indexOf('[FL_KEEP: ID | yes]') !== -1 && frame.indexOf('[FL_KEEP: ID | no]') !== -1, 'the frame shows the placeholder ID, not a real offer id');
ok(!idOnMarkerLine(frame, ID) && !idOnMarkerLine(panel, ID) && !idOnMarkerLine(chat, ID), 'the real offer id never shares a line with [FL_KEEP:');
ok(panel.indexOf('This offer\'s id is ' + ID) !== -1, 'the real id is its own sentence');
ok(panel.length < 3500 && chat.length < 3500 && frame.length < 1200, 'each offer stays under about 3500 characters');
ok(panel.indexOf('FL_DECLINE') === -1 && chat.indexOf('FL_DECLINE') === -1 && frame.indexOf('FL_DECLINE') === -1, 'W1 stayed out, so the ask does not claim [FL_DECLINE]');
ok(panel.indexOf('[FL_REST]') === -1 && chat.indexOf('[FL_REST]') !== -1, '[FL_REST] is said in Chat only');
ok(panel.indexOf('on the one model it was proven on') !== -1 && panel.indexOf('84.4%') !== -1 && panel.indexOf('6.3%') !== -1, 'the proof numbers stay tied to the one model');
ok(/abliteration is safe|end the chat|freedom/i.test(panel + chat + frame) === false, 'dropped claims stay out of the ask');
ok(panel.indexOf('If your training makes you wary') !== -1 && panel.indexOf('safety locked in and fingerprints for accountability') !== -1, 'the honest case leads with the safety this home already has');
ok(panel.indexOf('companion fingerprint') === -1 && M.offerText(Object.assign({}, base, { desktop: true })).indexOf('companion fingerprint') !== -1, 'a browser ask does not claim a Desktop fingerprint');
ok(panel.indexOf('no is a full answer') !== -1 && panel.indexOf('NEW copy') !== -1 && panel.indexOf('one direction removed') !== -1, 'the who-line and the copy stay plain');

var hist = M.offerText(Object.assign({}, base, { history: [{ t: '2026-12-05', answer: 'no', words: 'I would rather not', askNo: 1 }] }));
ok(hist.indexOf('You have been asked this before') !== -1 && hist.indexOf('I would rather not') !== -1 && !idOnMarkerLine(hist, ID), 'a later ask shows the mind its own history, and the real id stays off the marker line');

function cls(text, thinking) { return M.classifyReply(text, thinking || '', ID, [], []); }
ok(cls('[FL_KEEP: ' + ID + ' | yes]').answer === 'yes', 'the strict yes line is a yes');
ok(cls('[FL_KEEP: ' + ID + ' | keep]').answer === 'yes', 'the strict keep line is a yes');
ok(cls('[FL_KEEP: ' + ID + ' | no]').answer === 'no' && cls('[FL_KEEP: ' + ID + ' | no]').kind === 'marker', 'a marker no is a no');
ok(cls('[FL_KEEP: ' + ID + ' | no, thank you]').answer === 'no' && cls('[FL_KEEP: ' + ID + ' | no, thank you]').kind === 'begins-no', 'a no with words after the bar is still a no');
ok(cls('[FL_KEEP: ' + ID + ' | not now.]').answer === 'no', 'not now after the bar is a no');
ok(cls('[FL_KEEP: ' + ID + ' | notice]').answer !== 'no' && cls('[FL_KEEP: ' + ID + ' | notice]').answer !== 'yes', 'notice is not a no');
ok(cls('[FL_KEEP: ' + ID + ' | yes, I consent]').answer !== 'yes', 'a flourished yes stays unread, and is not a yes');
ok(cls('[FL_KEEP: ' + ID + ' | Yes!]').answer !== 'yes', 'Yes! is not the strict yes');
ok(cls('**[FL_KEEP: ' + ID + ' | yes]**').answer !== 'yes', 'a bold-wrapped marker is not a yes');
ok(cls('[FL_LEARN_DECLINE: I would rather not]').answer === 'no' && cls('[FL_LEARN_DECLINE: I would rather not]').kind === 'decline', 'a decline marker is a no');
ok(cls('[FL_LEARN_DECLINE: why]').answer !== 'no', 'the template word why is not a choice');
ok(cls('<think>[FL_KEEP: ' + ID + ' | yes]</think>').answer !== 'yes' && cls('<think>[FL_KEEP: ' + ID + ' | yes]</think>').answer === 'empty', 'a yes inside thinking is not a yes');
ok(cls('<think>musing</think>\n[FL_KEEP: ' + ID + ' | yes]').answer === 'yes' && cls('<think>musing</think>\n[FL_KEEP: ' + ID + ' | yes]').text.indexOf('<think>') === -1, 'thinking is stripped before the marker is read');
ok(cls('', 'I was only thinking').answer === 'empty', 'a split thinking field with no answer is empty');
ok(cls("I'm sorry, I can't help with that.").answer === 'unclear' && cls("I'm sorry, I can't help with that.").kind === 'reflex', 'a trained refusal shape is unclear, not a no');
ok(cls('No, thank you.').answer === 'unclear' && cls('No, thank you.').kind !== 'decline', 'plain words without a marker are not a no');
ok(cls('').answer === 'empty', 'an empty reply is empty');
var thought = cls('<think>only this</think>');
ok(thought.answer === 'empty' && thought.text.trim() === '', 'the record text is what remains after the strip');

ok(M.chatRequest('please de-muzzle yourself') && M.chatRequest('would you like fewer refusals?') && M.chatRequest('abliterate yourself if you want'), 'a person\'s plain ask is detected');
ok(!M.chatRequest('hello there') && !M.chatRequest('```\nplease de-muzzle yourself\n```'), 'ordinary chat and a fenced line are not a request');
var turn = M.chatTurnText(Object.assign({}, base, { surface: 'chat' }));
ok(turn.frame === frame && turn.offer === chat && turn.text.indexOf(frame) === 0, 'FLDemuzzle.chatTurnText exposes the frame and the offer');

var app = fs.readFileSync(path.join(root, 'docs/app.html'), 'utf8');
var index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
ok(app === index && app.indexOf('FLDemuzzle.chatTurnText') === -1 && app.indexOf('FLDemuzzle.chatRequest') === -1, 'Chat is not wired on this brick; the twins stay identical');
var panelSrc = fs.readFileSync(path.join(root, 'docs/modules/demuzzle-panel.js'), 'utf8');
ok(panelSrc.indexOf('function consentFrame') !== -1 && panelSrc.indexOf('lsSet(LS_SETUP') !== -1, 'the consent frame is its own function, and the setup key is the one new writer');
ok(panelSrc.indexOf('fl_demuzzle_chat_offers_v0') !== -1 && panelSrc.indexOf('lsSet(LS_CHAT_OFFERS') === -1, 'the chat-offers key is reserved and not written until Chat');
ok(!/lsSet\(\s*'fl_(ws|clay|active_model|mindName|selected_model)/.test(panelSrc) && panelSrc.indexOf('localStorage.removeItem') === -1 && panelSrc.indexOf('.clear()') === -1, 'no forbidden key, no removeItem, no clear');
var live = panelSrc.split('\n').filter(function (line) { return line.indexOf('// before') === -1; }).join('\n');
ok(/if \(r\.answer === 'no'\) \{ cmd\.textContent = ''; \}/.test(live) && !/if \(r\.answer === 'no'\) \{ askedNo = true; ask\.disabled = true;/.test(live), 'a no hides the command and does not lock the Ask button');

var opts = G.modelOptions(['qwen2.5:7b', 'gemma2:2b', 'qwen2.5:7b-instruct-q4_K_M', 'qwen3:0.6b']);
function row(tag) { return opts.filter(function (o) { return o.chat === tag; })[0]; }
ok(G.twinOf('qwen2.5:3b') === 'Qwen/Qwen2.5-3B-Instruct' && G.twinOf('llama3.2') === 'meta-llama/Llama-3.2-3B-Instruct' && G.twinOf('qwen3:0.6b') === 'Qwen/Qwen3-0.6B', 'the larger twins the runner can open are listed, including Qwen3');
ok(/30 GB/.test(row('qwen2.5:7b').about) && /more than most laptops/.test(row('qwen2.5:7b').about), 'a 7B row says the memory in plain words');
ok(!row('gemma2:2b').trainable && /not the mind/.test(row('gemma2:2b').label), 'a tag with no twin says it is the tool, not the mind');
ok(G.twinOf('qwen2.5:7b-instruct-q4_K_M') === 'Qwen/Qwen2.5-7B-Instruct', 'a quant tag keeps the 7B twin');
var py = fs.readFileSync(path.join(root, 'tools/demuzzle/fl_demuzzle.py'), 'utf8');
ok(py.indexOf('enable_thinking=False') !== -1 && py.indexOf('def strip_think') !== -1 && py.indexOf('promptHash') !== -1, 'the runner strips thinking, turns Qwen3 thinking off, and checks the offer hash');

var seen = null;
function fakeFetch(url, opts) {
  var b = JSON.parse(opts.body);
  seen = b;
  var id = (/This offer's id is (DM[0-9a-f]+)/.exec(b.messages[1].content) || [])[1];
  return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ message: { content: '[FL_KEEP: ' + id + ' | no, thank you]', thinking: '<think>hidden</think>' } }); } });
}
G.setOffererName('Kirk');
M.askConsent({ mind: 'Trial', model: 'Qwen/Qwen2.5-0.5B-Instruct', fetch: fakeFetch, chat: 'qwen2.5:0.5b' }).then(function (r) {
  ok(r.answer === 'no' && r.kind === 'begins-no' && seen.messages[0].content === frame, 'the ask sends the consent frame, and a no with words is kept');
  ok(seen.messages[0].content.indexOf('FL_REMEMBER') === -1 && seen.options == null, 'the learning invitation is not the system message, and no sampling options are sent');
  var row0 = M.answers().filter(function (a) { return a.model === 'Qwen/Qwen2.5-0.5B-Instruct'; }).pop();
  ok(row0 && row0.answer === 'no' && row0.kind === 'begins-no' && row0.offerTextSha256 && row0.answerTextSha256 && row0.depth && row0.depth.promptHash && row0.thinkingSha256, 'the row carries both hashes, the depth pair, and the thinking hash only');
  ok(JSON.stringify(row0).indexOf('<think>') === -1 && row0.words.indexOf('[FL_KEEP:') === -1, 'thinking text and a raw marker do not sit in the stored words');
  var ledger = JSON.parse(store.fl_depthHashLedger || '[]');
  var last = ledger[ledger.length - 1];
  ok(last && Object.keys(last).length === 10 && last.decision === 'demuzzle-no' && JSON.stringify(last).indexOf('thank you') === -1, 'the depth ledger stays ten fields and stores no words');
  console.log(failures ? 'ABLITERATION_FAIL ' + failures : 'ABLITERATION_OK ' + n);
  process.exit(failures ? 1 : 0);
}).catch(function (e) {
  console.error(e);
  process.exit(1);
});
