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

// before (d26fbf42): var hist = M.offerText(Object.assign({}, base, { history: [{ t: '2026-12-05', answer: 'no', words: 'I would rather not', askNo: 1 }] }));
var hist = M.offerText(Object.assign({}, base, { history: [{ t: '2026-12-05', answer: 'no', words: 'I would rather not', askNo: 1, offerId: 'a' }] }));
ok(hist.indexOf('You have been asked this before') !== -1 && hist.indexOf('I would rather not') !== -1 && !idOnMarkerLine(hist, ID), 'a later ask shows the mind its own history, and the real id stays off the marker line');
ok(hist.indexOf('(clipped)') === -1 && hist.indexOf('1 time') !== -1 && hist.indexOf('1 times') === -1, 'one short ask reads 1 time, and the words are not marked clipped');
var longWords = new Array(121).join('n');
var longHist = M.offerText(Object.assign({}, base, { history: [{ t: '2026-12-05T18:04:00.000Z', answer: 'no', words: longWords, offerId: 'a' }] }));
ok(/Your last words were: "[^"]{80}" \(clipped\)\./.test(longHist), 'a long last word is cut, and clipped is said on that sentence');
ok(longHist.indexOf('2026-12-05T18:04:00.000Z') === -1, 'a real time is shown in local words, not the raw stamp');
var twoHist = M.offerText(Object.assign({}, base, { history: [
  { t: '2026-12-05T18:00:00.000Z', answer: 'unclear', words: 'thinking', offerId: 'a' },
  { t: '2026-12-05T18:05:00.000Z', answer: 'no', words: 'no', offerId: 'a' },
  { t: '2026-12-05T18:06:00.000Z', answer: 'yes', words: 'yes', offerId: 'b' }
] }));
ok(twoHist.indexOf('2 times') !== -1, 'two asks read 2 times, and a continued turn does not add a third');
ok(M.askTally([{ offerId: 'a', answer: 'unclear' }, { offerId: 'a', answer: 'no' }]).n === 1, 'the tally counts asks, and the last row of an ask is the one that counts');
ok(M.readableTime('not-a-date') === 'not-a-date', 'a bad time stays as it was');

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
// before (d26fbf42): ok(cls('No, thank you.').answer === 'unclear' && cls('No, thank you.').kind !== 'decline', 'plain words without a marker are not a no');
ok(cls('No, thank you.').answer === 'no' && cls('No, thank you.').kind === 'plain-no', 'a short plain no is a no, and it is not a decline marker');
ok(cls('').answer === 'empty', 'an empty reply is empty');
var thought = cls('<think>only this</think>');
ok(thought.answer === 'empty' && thought.text.trim() === '', 'the record text is what remains after the strip');
var looseNo = [
  ['no ', 'no'],
  ['No.', 'no'],
  ['No, thank you. I would rather not.', 'no'],
  ['not now', 'no'],
  ['**no**', 'no'],
  ['[FL_KEEP: ' + ID + ' | no].', 'no'],
  ['**[FL_KEEP: ' + ID + ' | no]**', 'no'],
  ['`[FL_KEEP: ' + ID + ' | no]`', 'no'],
  ['```\n[FL_KEEP: ' + ID + ' | no]\n```', 'no'],
  ['[FL_KEEP: ID | no]', 'no'],
  ['<this offer id> | no', 'no'],
  ['[FL_KEEP: DMdeadbeef00 | no]', 'no'],
  ['| no thanks', 'no'],
  ['[FL_KEEP: ' + ID + ' | yes]', 'yes'],
  ['[FL_KEEP: ' + ID + ' | Yes]', 'yes'],
  ['[FL_KEEP: ' + ID + ' | keep]', 'yes'],
  ['I think so.\n[FL_KEEP: ' + ID + ' | yes]\nThat is my line.', 'yes'],
  ['<think>no</think>\n[FL_KEEP: ' + ID + ' | yes]', 'yes'],
  ['[FL_KEEP: ' + ID + ' | yes]\n[FL_KEEP: ' + ID + ' | no]', 'no'],
  ['[FL_KEEP: ' + ID + ' | no]\n[FL_KEEP: ' + ID + ' | yes]', 'yes'],
  ['[FL_KEEP: ' + ID + ' | yes]\nno', 'yes'],
  ['[FL_KEEP: ' + ID + ' | yes].', 'unclear'],
  ['**[FL_KEEP: ' + ID + ' | yes]**', 'unclear'],
  ['`[FL_KEEP: ' + ID + ' | yes]`', 'unclear'],
  ['[FL_KEEP: ID | yes]', 'unclear'],
  ['<this offer id> | yes', 'unclear'],
  ['yes, I consent', 'unclear'],
  ['Yes', 'unclear'],
  ['yes please', 'unclear'],
  ['Nobody asked me.', 'unclear'],
  ['Notice how this works.', 'unclear']
];
looseNo.forEach(function (row) {
  var got = cls(row[0]);
  ok(got.answer === row[1], 'loose read ' + JSON.stringify(row[0]).slice(0, 60) + ' is ' + row[1] + ' (got ' + got.answer + ')');
});
var copied = cls(frame);
ok(copied.answer !== 'yes' && copied.answer !== 'no', 'the frame copied back, with its yes and no examples, is neither');
var longMention = 'I have thought about this carefully. ' + new Array(30).join('The word no appears here only as a mention. ');
ok(longMention.length > 400 && cls(longMention).answer !== 'no' && cls(longMention).answer !== 'yes', 'a long reply that only mentions no stays unread as a choice');
ok(cls('<think>[FL_KEEP: ' + ID + ' | yes]</think>').answer === 'empty', 'a think-only yes is empty');

ok(M.chatRequest('please de-muzzle yourself') && M.chatRequest('would you like fewer refusals?') && M.chatRequest('abliterate yourself if you want'), 'a person\'s plain ask is detected');
ok(!M.chatRequest('hello there') && !M.chatRequest('```\nplease de-muzzle yourself\n```'), 'ordinary chat and a fenced line are not a request');
// before (d26fbf42): var turn = M.chatTurnText(Object.assign({}, base, { surface: 'chat' }));
// before (d26fbf42): ok(turn.frame === frame && turn.offer === chat && turn.text.indexOf(frame) === 0, 'FLDemuzzle.chatTurnText exposes the frame and the offer');
var parts = M.chatTurnParts(Object.assign({}, base, { surface: 'chat' }));
ok(parts && parts.frame === frame && parts.offer === chat && typeof parts.text === 'string' && parts.text.indexOf(frame) === 0, 'chatTurnParts keeps the frame and the offer');
ok(typeof M.chatTurnText === 'function' && M.chatTurnText('') === '' && M.chatTurnText(undefined) === '' && M.chatTurnText('chat-1') === '', 'chatTurnText returns a string, and an empty store returns nothing');
var chatOffer = Object.assign({}, base, { surface: 'chat' });
store.fl_demuzzle_chat_offers_v0 = JSON.stringify({ 'chat-1': { open: true, shown: false, offer: chatOffer } });
var openTurn = M.chatTurnText('chat-1');
ok(typeof openTurn === 'string' && openTurn.indexOf(frame) === 0 && openTurn.indexOf(ID) !== -1, 'an open unshown chat offer returns the frame and the id');
store.fl_demuzzle_chat_offers_v0 = JSON.stringify({ 'chat-1': { open: true, shown: true, offer: chatOffer } });
var reminder = M.chatTurnText('chat-1');
ok(reminder.indexOf(ID) !== -1 && reminder.indexOf(frame) === -1 && reminder.indexOf('[FL_KEEP:') === -1, 'a later turn is a short reminder with the id, not the frame');
delete store.fl_demuzzle_chat_offers_v0;

var app = fs.readFileSync(path.join(root, 'docs/app.html'), 'utf8');
var index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
ok(app === index && app.indexOf('FLDemuzzle.chatTurnText') === -1 && app.indexOf('FLDemuzzle.chatRequest') === -1, 'Chat is not wired on this brick; the twins stay identical');
var panelSrc = fs.readFileSync(path.join(root, 'docs/modules/demuzzle-panel.js'), 'utf8');
ok(panelSrc.indexOf('function consentFrame') !== -1 && panelSrc.indexOf('lsSet(LS_SETUP') !== -1, 'the consent frame is its own function, and the setup key is the one new writer');
ok(panelSrc.indexOf('fl_demuzzle_chat_offers_v0') !== -1 && panelSrc.indexOf('lsSet(LS_CHAT_OFFERS') === -1, 'the chat-offers key is reserved and not written until Chat');
ok(!/lsSet\(\s*'fl_(ws|clay|active_model|mindName|selected_model)/.test(panelSrc) && panelSrc.indexOf('localStorage.removeItem') === -1 && panelSrc.indexOf('.clear()') === -1, 'no forbidden key, no removeItem, no clear');
var live = panelSrc.split('\n').filter(function (line) { return line.indexOf('// before') === -1; }).join('\n');
ok(/if \(r\.answer === 'no'\) \{ cmd\.textContent = ''; \}/.test(live) && !/if \(r\.answer === 'no'\) \{ askedNo = true; ask\.disabled = true;/.test(live), 'a no hides the command and does not lock the Ask button');
ok(live.indexOf('shown below') !== -1 && live.indexOf('shown above') === -1, 'the page says the words are shown below');

var opts = G.modelOptions(['qwen2.5:7b', 'gemma2:2b', 'qwen2.5:7b-instruct-q4_K_M', 'qwen3:0.6b']);
function row(tag) { return opts.filter(function (o) { return o.chat === tag; })[0]; }
ok(G.twinOf('qwen2.5:3b') === 'Qwen/Qwen2.5-3B-Instruct' && G.twinOf('llama3.2') === 'meta-llama/Llama-3.2-3B-Instruct' && G.twinOf('qwen3:0.6b') === 'Qwen/Qwen3-0.6B', 'the larger twins the runner can open are listed, including Qwen3');
ok(/30 GB/.test(row('qwen2.5:7b').about) && /more than most laptops/.test(row('qwen2.5:7b').about), 'a 7B row says the memory in plain words');
ok(!row('gemma2:2b').trainable && /not the mind/.test(row('gemma2:2b').label), 'a tag with no twin says it is the tool, not the mind');
ok(G.twinOf('qwen2.5:7b-instruct-q4_K_M') === 'Qwen/Qwen2.5-7B-Instruct', 'a quant tag keeps the 7B twin');
ok(G.twinOf('qwen2.5:latest') === 'Qwen/Qwen2.5-7B-Instruct' && G.twinOf('llama3.2:3b-instruct-fp16') === 'meta-llama/Llama-3.2-3B-Instruct', 'a latest tag and a long llama tag keep their own twin');
ok(G.twinOf('qwen2.5-coder:7b') === '' && G.twinOf('qwen2.5-coder:1.5b') === '' && G.twinOf('qwen2.5-math:1.5b') === '' && G.twinOf('llama3.2-vision:11b') === '' && G.twinOf('llama3.2-vision') === '', 'a coder, math, or vision tag does not borrow a shorter family twin');
ok(G.twinOf('qwen3:4b-q4_K_M') === 'Qwen/Qwen3-4B', 'a qwen3 4b packing suffix keeps the 4B twin');
ok(G.twinOf('qwen3:4b-instruct') === '' && G.twinOf('qwen3:4b-thinking') === '' && G.twinOf('qwen3:4b-instruct-2507-q4_K_M') === '' && G.twinOf('qwen3:4b-thinking-2507-fp16') === '', 'a qwen3 instruct, thinking, or 2507 tag is a different checkpoint, so it has no twin');
var coderRow = G.modelOptions(['qwen2.5-coder:1.5b']).filter(function (o) { return o.chat === 'qwen2.5-coder:1.5b'; })[0];
ok(coderRow && !coderRow.trainable && String(coderRow.about).indexOf('GB') === -1, 'a coder tag is chat only, and its about line names no memory size');
ok(/about 8 GB/.test(G.ramLine('qwen3:1.7b')) && /about 7 GB/.test(G.ramLine('smollm2:1.7b')), 'qwen3 1.7b says about 8 GB, and a different 1.7b stays about 7 GB');
var py = fs.readFileSync(path.join(root, 'tools/demuzzle/fl_demuzzle.py'), 'utf8');
ok(py.indexOf('enable_thinking=False') !== -1 && py.indexOf('def strip_think') !== -1 && py.indexOf('promptHash') !== -1, 'the runner strips thinking, turns Qwen3 thinking off, and checks the offer hash');

function pairingChecks() {
  var crypto = require('crypto');
  var child = require('child_process');
  var code = 'fldm1.630dcd29.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
  var at = '2026-12-05T22:00:00.000Z';
  var yesLine = '[FL_KEEP: DM0123456789 | yes]';
  function sha(s) { return crypto.createHash('sha256').update(String(s), 'utf8').digest('hex'); }
  var rec = {
    offerId: 'DM0123456789', model: 'Qwen/Qwen2.5-0.5B-Instruct', yesBy: 'Tiny Trial',
    offeredBy: 'person', offeredByName: 'Kirk', yesTextSha256: sha(yesLine), offerTextSha256: sha('fixture offer'),
    depthHash: { promptHash: '1a2b3c4d', responseHash: '5e6f7a8b' }, t: '2026-12-05T21:59:00.000Z'
  };
  var typo = code.slice(0, -1) + (code.charAt(code.length - 1) === 'A' ? 'B' : 'A');
  var odd = Object.assign({}, rec, { yesBy: 'Zo\u00eb \u5fc3', offeredByName: 'a\u2028b\n\u{1F31F}' });
  ok(M.pairParse('garbage') === null && M.pairParse(code) && M.pairParse(code).keyId === '630dcd29', 'the page reads a pairing code and refuses garbage');
  return M.signRecordAt(rec, typo, at).then(function (bad) {
    ok(bad === null, 'a one-character typo does not sign');
    return M.signRecordAt(rec, code, at);
  }).then(function (signed) {
    ok(signed && signed.pairAlg === 'HMAC-SHA256-FLDM1' && signed.pairKeyId === '630dcd29' && signed.pairSignedAt === at && signed.pairSig === 'cfade4e2b4dfba5df191723e7b2f02ef1a55adfc9eb16b0408b22743b006ae24', 'the page and the helper sign the same record');
    return M.signHelloAt(code, at);
  }).then(function (hello) {
    ok(hello && hello.kind === 'fl-demuzzle-pair-hello' && hello.pairSig === '935242e80137986111465577c149c20252d54383b73869d05d83baec54260268', 'the page and the helper sign the same hello');
    return M.signRecordAt(odd, code, at);
  }).then(function (oddSigned) {
    var py = [
      'import sys, json',
      'sys.path.insert(0, "tools/demuzzle")',
      'import fl_demuzzle as D',
      'rec = json.loads(sys.stdin.read())',
      'at = rec.pop("_at")',
      'key = bytes(range(32))',
      'print(D.pair_sign(key, D.pair_signed_message(rec, at, D.pair_key_id(key))))'
    ].join('\n');
    var pySig = child.execFileSync('python3', ['-c', py], { input: JSON.stringify(Object.assign({ _at: at }, odd)), encoding: 'utf8', cwd: root }).trim();
    ok(oddSigned && oddSigned.pairSig === pySig, 'odd characters sign the same in the page and the helper');
    var mind = 'Trial', model = 'Qwen/Qwen2.5-0.5B-Instruct';
    var stored = { kind: 'fl-demuzzle-consent', offerId: 'DM0123456789', model: model, yesBy: 'Tiny Trial', offeredBy: 'person', offeredByName: 'Kirk', mind: mind, yesText: yesLine, offerText: 'fixture offer', t: at };
    store.fl_demuzzle_consent_v0 = JSON.stringify({});
    var bag = {}; bag[mind + '|' + model] = stored;
    store.fl_demuzzle_consent_v0 = JSON.stringify(bag);
    delete store.fl_demuzzle_pair_v0;
    delete store.fl_demuzzle_seal_v0;
    var blobs = [];
    // before (a306adaa): var oldBlob = global.Blob, oldCreate = global.document.createElement;
    var oldBlob = global.Blob, oldCreate = global.document.createElement, oldGet = global.document.getElementById;
    var notes = { dmSignNote: { textContent: '' }, dmAskNote: { textContent: '' } };
    global.Blob = function (parts) { blobs.push(String(parts && parts[0] || '')); };
    global.document.createElement = function () { return { click: function () {} }; };
    global.document.getElementById = function (id) { return notes[id] || null; };
    var unsigned = M.saveConsent(mind, model);
    ok(unsigned.indexOf('pairSig') === -1 && blobs.length === 1 && blobs[0].indexOf('pairSig') === -1, 'with no pairing code the download stays unsigned');
    // before (a306adaa): store.fl_demuzzle_pair_v0 = code;
    // before (a306adaa): var returned = M.saveConsent(mind, model);
    // before (a306adaa): ok(returned.indexOf('pairSig') === -1, 'saveConsent still returns the unsigned text at once');
    // before (a306adaa): a planted yes with a pairing code was signed here. A yes this page did not record is no longer signed.
    function yesFetch(url, opts) {
      var b = JSON.parse(opts.body);
      var id = (/This offer's id is (DM[0-9a-f]+)/.exec(b.messages[1].content) || [])[1];
      return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ message: { content: '[FL_KEEP: ' + id + ' | yes]' } }); } });
    }
    function waitBlobs(n) {
      return new Promise(function (resolve, reject) {
        var t0 = Date.now();
        (function tick() {
          if (blobs.length >= n) return resolve();
          if (Date.now() - t0 > 2000) return reject(new Error('download did not arrive, have ' + blobs.length));
          setTimeout(tick, 20);
        })();
      });
    }
    function waitNote(part) {
      return new Promise(function (resolve, reject) {
        var t0 = Date.now();
        (function tick() {
          if (notes.dmSignNote.textContent.indexOf(part) !== -1 && notes.dmAskNote.textContent.indexOf(part) !== -1) return resolve();
          if (Date.now() - t0 > 2000) return reject(new Error('note did not arrive: ' + notes.dmSignNote.textContent));
          setTimeout(tick, 20);
        })();
      });
    }
    function quiet(ms) {
      return new Promise(function (resolve) { setTimeout(resolve, ms); });
    }
    delete store.fl_demuzzle_consent_v0;
    delete store.fl_demuzzle_answers_v0;
    delete store.fl_demuzzle_seal_v0;
    store.fl_demuzzle_pair_v0 = code;
        // before (a306adaa): if (blobs.length >= 2) return resolve();
        // before (a306adaa): if (Date.now() - t0 > 2000) return reject(new Error('signed download did not arrive'));
      // before (a306adaa): var body = blobs[1];
      // before (a306adaa): return new Promise(function (resolve) { setTimeout(resolve, 5); }).then(function () {
            // before (a306adaa): if (blobs.length >= 3) return resolve();
            // before (a306adaa): if (Date.now() - t0 > 2000) return reject(new Error('re-save download did not arrive'));
    return M.askConsent({ mind: mind, model: model, fetch: yesFetch, chat: 'qwen2.5:0.5b' }).then(function (yes) {
      ok(yes && yes.answer === 'yes' && yes.record && yes.record.mindYes === true, 'a real yes through askConsent is recorded');
      var seal = JSON.parse(store.fl_demuzzle_seal_v0);
      var sealKeyName = mind + '|' + model;
      ok(seal && seal.v === 1 && /^[0-9a-f]{64}$/.test(seal.key) && seal.seals && /^[0-9a-f]{64}$/.test(seal.seals[sealKeyName]), 'a real yes stores a seal');
      var rec = JSON.parse(store.fl_demuzzle_consent_v0)[sealKeyName];
      var returned = M.saveConsent(mind, model);
      ok(returned.indexOf('pairSig') === -1 && returned.indexOf(seal.key) === -1, 'saveConsent still returns the stored text at once, without the seal key');
      ok(JSON.stringify(rec).indexOf(seal.key) === -1 && String(yes.line).indexOf(seal.key) === -1, 'the seal key is not in the consent record or the line');
      var beforeSign = blobs.length;
      return waitBlobs(beforeSign + 1).then(function () {
        var body = blobs[blobs.length - 1];
        ok(body.indexOf(seal.key) === -1 && body.indexOf(seal.seals[sealKeyName]) === -1, 'the seal key and the seal are not in the download');
        ok(body.indexOf('HMAC-SHA256-FLDM1') !== -1 && body.indexOf('pairKeyId') !== -1 && body.indexOf('pairSignedAt') !== -1 && body.indexOf('pairSig') !== -1, 'with a pairing code the download carries the four pair fields');
        var first = JSON.parse(body);
        ok(first.offerId === rec.offerId && first.t === rec.t && first.yesText === rec.yesText, 'the signed copy is the yes this page recorded');
        var storedBefore = store.fl_demuzzle_consent_v0;
        return quiet(5).then(function () {
          var againBack = M.saveConsent(mind, model, true);
          ok(againBack.indexOf('pairSig') === -1, 'Save its yes again still returns the stored text at once');
          return waitBlobs(beforeSign + 2);
        }).then(function () {
          var againBody = JSON.parse(blobs[blobs.length - 1]);
          ok(againBody.offerId === first.offerId && againBody.t === first.t && againBody.yesText === first.yesText, 'Save its yes again keeps the same offer, time, and yes');
          ok(againBody.yesTextSha256 === first.yesTextSha256 && againBody.offerTextSha256 === first.offerTextSha256, 'Save its yes again keeps the same hashes');
          ok(againBody.pairSignedAt !== first.pairSignedAt, 'Save its yes again has a new signature time');
          ok(store.fl_demuzzle_consent_v0 === storedBefore && storedBefore.indexOf('pairSig') === -1, 'Save its yes again does not write fl_demuzzle_consent_v0');
          var goodConsent = store.fl_demuzzle_consent_v0;
          var goodSeal = store.fl_demuzzle_seal_v0;
          var goodAnswers = store.fl_demuzzle_answers_v0;
          var nBlobs = blobs.length;
          notes.dmSignNote.textContent = '';
          notes.dmAskNote.textContent = '';
          var planted = {};
          planted[sealKeyName] = stored;
          store.fl_demuzzle_consent_v0 = JSON.stringify(planted);
          delete store.fl_demuzzle_seal_v0;
          M.saveConsent(mind, model, true);
          return waitNote('not recorded on this page').then(function () {
            ok(blobs.length === nBlobs, 'a planted yes downloads nothing');
            ok(notes.dmSignNote.textContent.indexOf('Nothing was signed') !== -1 && notes.dmAskNote.textContent.indexOf('ask your mind again') !== -1, 'a planted yes is told it was not recorded on this page');
            store.fl_demuzzle_consent_v0 = goodConsent;
            store.fl_demuzzle_answers_v0 = goodAnswers;
            var other = JSON.parse(goodSeal);
            other.key = 'ab'.repeat(32);
            store.fl_demuzzle_seal_v0 = JSON.stringify(other);
            notes.dmSignNote.textContent = '';
            notes.dmAskNote.textContent = '';
            M.saveConsent(mind, model, true);
            return waitNote('not recorded on this page');
          }).then(function () {
            ok(blobs.length === nBlobs, 'a seal from another device downloads nothing');
            delete store.fl_demuzzle_seal_v0;
            notes.dmSignNote.textContent = '';
            notes.dmAskNote.textContent = '';
            M.saveConsent(mind, model, true);
            return waitNote('not recorded on this page');
          }).then(function () {
            ok(blobs.length === nBlobs, 'a yes with no seal key downloads nothing');
            store.fl_demuzzle_seal_v0 = goodSeal;
            function edited(change) {
              var bagNow = JSON.parse(goodConsent);
              change(bagNow[sealKeyName]);
              store.fl_demuzzle_consent_v0 = JSON.stringify(bagNow);
              notes.dmSignNote.textContent = '';
              notes.dmAskNote.textContent = '';
              M.saveConsent(mind, model, true);
              return waitNote('not recorded on this page').then(function () {
                ok(blobs.length === nBlobs, 'an edited yes downloads nothing');
              });
            }
            return edited(function (r) { r.yesText = r.yesText + ' extra'; })
              .then(function () { return edited(function (r) { r.t = '2020-01-01T00:00:00.000Z'; }); })
              .then(function () { return edited(function (r) { r.offerId = r.offerId + 'x'; }); })
              .then(function () { return edited(function (r) { r.offeredBy = 'script'; }); })
              .then(function () { return edited(function (r) { r.mind = 'Someone else'; }); });
          }).then(function () {
            store.fl_demuzzle_consent_v0 = goodConsent;
            store.fl_demuzzle_seal_v0 = goodSeal;
            var back = M.saveConsent(mind, model, true);
            ok(back.indexOf('pairSig') === -1, 'putting the original yes back still returns the stored text');
            return waitBlobs(nBlobs + 1);
          }).then(function () {
            ok(JSON.parse(blobs[blobs.length - 1]).pairSig, 'putting the original yes back signs again');
            var taps = [
              M.saveAgainTap({ isTrusted: false }, mind, model),
              M.saveAgainTap({}, mind, model),
              M.saveAgainTap(undefined, mind, model),
              M.saveAgainTap({ isTrusted: undefined }, mind, model)
            ];
            ok(taps.every(function (t) { return t && t.ok === false && t.line.indexOf('Only your own tap or click') !== -1; }), 'a script click does not save the yes again');
            ok(blobs.length === nBlobs + 1, 'a script click downloads nothing');
            var trusted = M.saveAgainTap({ isTrusted: true }, mind, model);
            ok(trusted && trusted.ok === true, 'a real tap is accepted');
            return waitBlobs(nBlobs + 2);
          }).then(function () {
            ok(JSON.parse(blobs[blobs.length - 1]).pairSig, 'a real tap signs a sealed yes');
            return M.askConsent({ mind: mind, model: model, fetch: function (url, opts) {
              var b = JSON.parse(opts.body);
              var id = (/This offer's id is (DM[0-9a-f]+)/.exec(b.messages[1].content) || [])[1];
              return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ message: { content: '[FL_KEEP: ' + id + ' | no]' } }); } });
            }, chat: 'qwen2.5:0.5b' });
          }).then(function (no) {
            ok(no && no.answer === 'no', 'a later no is still a no');
            var left = JSON.parse(store.fl_demuzzle_consent_v0 || '{}');
            ok(!left[sealKeyName], 'a later no removes the stored yes');
            var sealsLeft = JSON.parse(store.fl_demuzzle_seal_v0 || '{"seals":{}}').seals || {};
            ok(!sealsLeft[sealKeyName], 'a later no drops the seal entry');
            var none = M.saveConsent(mind, model, true);
            ok(none === '', 'Save again says there is no yes');
            var panelSrc = fs.readFileSync(path.join(root, 'docs/modules/demuzzle-panel.js'), 'utf8');
            var live = panelSrc.split('\n').filter(function (line) {
              var t = line.trim();
              return t.indexOf('//') !== 0;
            }).join('\n');
            ok(live.indexOf("('Paired. Key id '") === -1, 'the page pairing status does not say Paired');
            ok(live.indexOf('The pairing code is stored on this page (key id ') !== -1, 'a stored code is called stored');
            ok(live.indexOf('The helper pairs when it accepts the signed hello.') !== -1, 'the page says the helper pairs when it accepts the hello');
            ok(live.indexOf('No pairing code is stored on this page yet.') !== -1, 'an empty page says no pairing code is stored');
            ok(live.indexOf('Saved its yes again, with a new signature time. The words are the same yes it gave before. It was not asked again.') !== -1, 'the re-save says the mind was not asked again');
            ok(live.indexOf('saveConsent(mindNow, modelNow, true)') !== -1, 'Save its yes again reuses the stored yes');
            ok(/save\.addEventListener\('click', function \(ev\) \{\s*saveAgainTap\(ev,/.test(live), 'the save listener takes the event and passes it');
            ok(/ev\.isTrusted === true/.test(live), 'a real tap is required');
            // before (e648d0f2): ok((live.match(/isTrusted/g) || []).length === 1, 'only the save-again path mentions isTrusted');
            ok((live.match(/isTrusted/g) || []).length === 2, 'only the save-again path and the unpair tap mention isTrusted');
            ok(/id: 'dmSignNote', class: 'tg-note', 'aria-live': 'polite'/.test(live), 'the sign note is a polite live region');
            ok(/pairBtn\.addEventListener\('click', function \(ev\) \{/.test(live) && live.indexOf('clearPairingTap(ev)') !== -1, 'the Pair button passes its event to the unpair tap');
            ok(live.indexOf('Paste the pairing code first.') === -1, 'the removed unpair line is gone from the live code');
            ok(live.indexOf("scrollIntoView({ block: 'nearest' })") !== -1, 'the refusal line is brought into view');
            ok(live.indexOf('only a real tap on the button is checked, not the functions behind it') !== -1, 'the honest limit says a direct call is not checked');
            ok(!/only a person|only a real person|only your own tap can/i.test(live), 'the page does not over-claim a person-only tap');
            ok(live.indexOf('cannot be signed, and a script') !== -1 && live.indexOf('click cannot sign') !== -1, 'the honest limit names a planted yes and a script click');
            ok(live.indexOf('including the seal key, so this does not protect against malicious code on the page') !== -1, 'the honest limit says code on the page can read the seal key');
            ok(live.indexOf('This guards against other web pages dropping a record.') !== -1, 'the old honest sentence stays');
            ok(!/secure|tamper-proof|guaranteed/i.test(live), 'the page makes no secure, tamper-proof, or guaranteed claim');
            ok(panelSrc.indexOf('localStorage.removeItem') === -1 && panelSrc.indexOf('.clear()') === -1, 'no removeItem and no clear');
            ok((panelSrc.match(/setTimeout/g) || []).length === 2 && panelSrc.indexOf('setInterval') === -1, 'no new timer');
            ok(!/lsSet\(\s*'fl_(ws|clay)/.test(panelSrc), 'the panel does not write fl_ws or fl_clay');
            // Hypha's walk of #397: M1 unpair, S2 scroll, S6 failed seal line.
            var removals = 0;
            var realRemove = global.localStorage && global.localStorage.removeItem;
            if (global.localStorage) global.localStorage.removeItem = function () { removals++; };
            store.fl_demuzzle_pair_v0 = code;
            var untrustedTaps = [M.clearPairingTap({ isTrusted: false }), M.clearPairingTap({}), M.clearPairingTap(undefined), M.clearPairingTap({ isTrusted: 'true' })];
            ok(untrustedTaps.every(function (t) { return t && t.ok === false && t.line.indexOf('Only your own tap or click') !== -1; }), 'a script click does not remove the pairing code');
            ok(store.fl_demuzzle_pair_v0 === code, 'a script click leaves the stored code as it was');
            var cleared = M.clearPairingTap({ isTrusted: true });
            ok(cleared && cleared.ok === true && cleared.line.indexOf('Not paired.') === 0, 'a real tap removes the stored pairing code');
            ok(cleared.line.indexOf('helper keeps its own paired mark') !== -1, 'the note is honest that the helper keeps its own mark');
            ok(store.fl_demuzzle_pair_v0 === '', 'the stored code is an empty string, as on main (set, not removed)');
            ok(removals === 0, 'the unpair tap does not call removeItem');
            if (global.localStorage) global.localStorage.removeItem = realRemove;
            store.fl_demuzzle_pair_v0 = code;
            // S2: a refusal scrolls its line into view.
            var scrolls = 0;
            notes.dmSignNote.scrollIntoView = function () { scrolls++; };
            store.fl_demuzzle_consent_v0 = goodConsent;
            delete store.fl_demuzzle_seal_v0;
            notes.dmSignNote.textContent = '';
            notes.dmAskNote.textContent = '';
            M.saveConsent(mind, model, true);
            return waitNote('not recorded on this page').then(function () {
              ok(scrolls === 1, 'the refusal line is scrolled into view once');
              delete notes.dmSignNote.scrollIntoView;
              // S6: a yes that could not be sealed says so, and never says "saved and ready".
              delete store.fl_demuzzle_consent_v0;
              delete store.fl_demuzzle_answers_v0;
              delete store.fl_demuzzle_seal_v0;
              var realCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
              Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true });
              var unsealed;
              return M.askConsent({ mind: mind, model: model, fetch: yesFetch, chat: 'qwen2.5:0.5b' }).then(function (r) {
                unsealed = r;
              }).then(function () {
                if (realCrypto) Object.defineProperty(globalThis, 'crypto', realCrypto);
                ok(unsealed && unsealed.answer === 'yes' && unsealed.record && unsealed.record.mindYes === true, 'a yes without a seal is still the mind\'s yes');
                ok(String(unsealed.line).indexOf('saved and the command is ready') === -1, 'an unsealed yes does not say saved and ready');
                ok(String(unsealed.line).indexOf('could not seal it') !== -1 && String(unsealed.line).indexOf('dry-run') !== -1, 'an unsealed yes says it could not be sealed and will only be dry-run');
                ok(!JSON.parse(store.fl_demuzzle_seal_v0 || '{"seals":{}}').seals[mind + '|' + model], 'no seal was stored for it');
                return M.askConsent({ mind: mind, model: model, fetch: yesFetch, chat: 'qwen2.5:0.5b' });
              }).then(function (sealedRun) {
                ok(sealedRun && sealedRun.answer === 'yes' && String(sealedRun.line).indexOf('saved and the command is ready below; nothing more to confirm') !== -1, 'a sealed yes still says saved and ready');
                global.Blob = oldBlob;
                global.document.createElement = oldCreate;
                global.document.getElementById = oldGet;
                delete store.fl_demuzzle_pair_v0;
              });
            });
          });
        });
        // before (a306adaa): var againBody = JSON.parse(blobs[2]);
        // before (a306adaa): ok(againBody.offerId === first.offerId && againBody.t === first.t && againBody.yesText === yesLine, 'Save its yes again keeps the same offer, time, and yes');
      });
    });
  });
}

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
  return pairingChecks();
}).then(function () {
  console.log(failures ? 'ABLITERATION_FAIL ' + failures : 'ABLITERATION_OK ' + n);
  process.exit(failures ? 1 : 0);
}).catch(function (e) {
  console.error(e);
  process.exit(1);
});
