#!/usr/bin/env node
// File-only smoke: Workshop polish 1 — plain labels, one Learn door, Garden glass.
// Reads only the five files listed below. Never opens a page.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const repo = path.join(__dirname, '..', '..');
const ALLOW = [
  'docs/modules/workshop.js',
  'docs/app.html',
  'index.html',
  'docs/library/LOCK_MANIFEST_v0.1.json',
  'docs/modules/WORKSHOP-POLISH-1.md'
];

function readAllowed(rel) {
  assert.ok(ALLOW.indexOf(rel) !== -1, 'not on the allow-list: ' + rel);
  return fs.readFileSync(path.join(repo, rel), 'utf8');
}

const ws = readAllowed('docs/modules/workshop.js');
const app = readAllowed('docs/app.html');
const index = readAllowed('index.html');
const lock = readAllowed('docs/library/LOCK_MANIFEST_v0.1.json');
const note = readAllowed('docs/modules/WORKSHOP-POLISH-1.md');

assert.strictEqual(app, index, 'docs/app.html and index.html must be byte-identical');

const appMd5 = crypto.createHash('md5').update(app, 'utf8').digest('hex');
// before (199de1b6): assert.strictEqual(appMd5, 'ab8589557950e7074b4e0b97dcccd23d', 'app.html md5 matches LOCK pin');
// before (472de215): assert.strictEqual(appMd5, '5fcc913fc6b5ff3a20f828c1026ff2a0', 'app.html md5 matches LOCK pin');
// before (cee5cbe1): assert.strictEqual(appMd5, '724394925650cb0abb8aead5ced1f5b7', 'app.html md5 matches LOCK pin');
// before (42e70942): assert.strictEqual(appMd5, '7ba3c92f924c9db1c9a71f1c7519c34d', 'app.html md5 matches LOCK pin');
// before (77beee8a): assert.strictEqual(appMd5, '6cdab522095b2b93c620bdddf64b4138', 'app.html md5 matches LOCK pin');
// before (28fefa17): assert.strictEqual(appMd5, '1e7832ba375be7d759e83a49e8aba8d8', 'app.html md5 matches LOCK pin');
// before (e79c189f): assert.strictEqual(appMd5, '06c8ea4f8fc9da3f13e18269eebac84a', 'app.html md5 matches LOCK pin');
// before (460e24b1): assert.strictEqual(appMd5, '97a1b0069e6c2ed58c6555f0135992c5', 'app.html md5 matches LOCK pin');
// before (3d1025a1): assert.strictEqual(appMd5, '29788813f73e3675c1b0834b5c1c0103', 'app.html md5 matches LOCK pin');
// before (51fcc1ae): assert.strictEqual(appMd5, 'e96507a6cfe9d9d610567aeecd367be2', 'app.html md5 matches LOCK pin');
// before (d7ece014): assert.strictEqual(appMd5, '823d92b5d2892b6cdc49573d08ebac7c', 'app.html md5 matches LOCK pin');
// before (428bcd31): assert.strictEqual(appMd5, '518387b0c2782794292fa7781bb300f0', 'app.html md5 matches LOCK pin');
// before (91782737): assert.strictEqual(appMd5, '3bd424b762af9ae1cdef30946d2b0c8e', 'app.html md5 matches LOCK pin');
// before (f8498665): assert.strictEqual(appMd5, 'e333b7433f96f7f5b0bc2dfe32b641d1', 'app.html md5 matches LOCK pin');
// before (68c4ccda): assert.strictEqual(appMd5, 'e31c7a88789cb6f90c28f3db7183bb91', 'app.html md5 matches LOCK pin');
// before (630b145a): assert.strictEqual(appMd5, '71b9eb58d8fcc01acdf53143e22e4f81', 'app.html md5 matches LOCK pin');
// before (630b145a): assert.strictEqual(appMd5, '9248bd0f419c7fdc599b891155ed7cdb', 'app.html md5 matches LOCK pin');
// before (9622b614): assert.strictEqual(appMd5, 'c1b862ad07a731b8bcdb7ca78c80d920', 'app.html md5 matches LOCK pin');
// before (a306adaa): assert.strictEqual(appMd5, 'e6effb09ab94bea59dcf4f0f145c1930', 'app.html md5 matches LOCK pin');
// before (2bf91297): assert.strictEqual(appMd5, '169a7e90672244ae82a9ab9b5449e981', 'app.html md5 matches LOCK pin');
// before (82a8d5f7): assert.strictEqual(appMd5, 'ca8db1cf1df1a7c3e9aa8b2358355ac6', 'app.html md5 matches LOCK pin');
// before (aa7d0dba): assert.strictEqual(appMd5, '72016a294ba1c21b7e90b98aa40a4c2d', 'app.html md5 matches LOCK pin');
// before (d4e28ded): assert.strictEqual(appMd5, '07189b65e9f4a5b9224c7b622203d4dc', 'app.html md5 matches LOCK pin');
// before (9b02ae46): assert.strictEqual(appMd5, '34d39888b96052aa495bac7ce7fc4ce5', 'app.html md5 matches LOCK pin');
// before (eaddc2b7): assert.strictEqual(appMd5, '340df993177b435b55b80449812a642a', 'app.html md5 matches LOCK pin');
// before (00820b30): assert.strictEqual(appMd5, '8c802390660e831eb308f2563823733e', 'app.html md5 matches LOCK pin');
// before (1fd86943): assert.strictEqual(appMd5, '137d5a0d7c8325a86d423afbd3b9dbd3', 'app.html md5 matches LOCK pin');
// before (047904ac): assert.strictEqual(appMd5, '8fa79520fc250757cac1e24c0fecebd2', 'app.html md5 matches LOCK pin');
// before (95a12517): assert.strictEqual(appMd5, 'cf2993e90641b594ad51b718de26ae2f', 'app.html md5 matches LOCK pin');
// before (5747c486): assert.strictEqual(appMd5, '1fdb3284bf466cc71dae66f97ac54617', 'app.html md5 matches LOCK pin');
assert.strictEqual(appMd5, 'ec3a3e517fb2354e62b06bad1cf4ceda', 'app.html md5 matches LOCK pin');

const lockJson = JSON.parse(lock);
const appRows = lockJson.files['docs/app.html'];
const indexRows = lockJson.files['index.html'];
assert.ok(appRows && appRows.length >= 13, 'LOCK docs/app.html still has prior pins');
assert.ok(indexRows && indexRows.length >= 13, 'LOCK index.html still has prior pins');
assert.strictEqual(appRows[appRows.length - 1].md5, appMd5, 'LOCK last docs/app.html row');
assert.strictEqual(indexRows[indexRows.length - 1].md5, appMd5, 'LOCK last index.html row');
// before (199de1b6): assert.strictEqual(appRows[appRows.length - 1].since, 'v-workshop-polish-1-hold-1');
assert.ok(appRows.some(function (r) { return r.since === 'v-workshop-polish-1-hold-1' && r.md5 === 'ab8589557950e7074b4e0b97dcccd23d'; }), 'workshop-polish-1-hold-1 pin kept');
// before (472de215): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-clay-calm-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-chat-clay-calm-v0.1' && r.md5 === '5fcc913fc6b5ff3a20f828c1026ff2a0'; }), 'chat-clay-calm pin kept');
assert.ok(appRows.some(function (r) { return r.since === 'v-gc-front-door-v0.1' && r.md5 === '724394925650cb0abb8aead5ced1f5b7'; }), 'first front-door pin kept');
assert.ok(appRows.some(function (r) { return r.since === 'v-gc-front-door-v0.1' && r.md5 === '7ba3c92f924c9db1c9a71f1c7519c34d'; }), 'front door finish pin kept');
// before (42e70942): assert.strictEqual(appRows[appRows.length - 1].since, 'v-gc-front-door-v0.1');
// before (77beee8a): assert.strictEqual(appRows[appRows.length - 1].since, 'v-gc-one-mind-chip-v0.1');
// before (28fefa17): assert.strictEqual(appRows[appRows.length - 1].since, 'v-gc-mind-sheet-polish-v0.1');
// before (e79c189f): assert.strictEqual(appRows[appRows.length - 1].since, 'v-gc-mind-sheet-polish-v0.2');
// before (460e24b1): assert.strictEqual(appRows[appRows.length - 1].since, 'v-gc-mind-sheet-polish-v0.3');
// before (3d1025a1): assert.strictEqual(appRows[appRows.length - 1].since, 'v-gc-mind-sheet-polish-v0.4');
// before (91782737): assert.strictEqual(appRows[appRows.length - 1].since, 'v-gc-connect-hygiene-v0.1');
// before (f8498665): assert.strictEqual(appRows[appRows.length - 1].since, 'v-mind-rest-split-v0.1');
// before (68c4ccda): assert.strictEqual(appRows[appRows.length - 1].since, 'v-model-picker-everywhere-v0.1');
// before (630b145a): assert.strictEqual(appRows[appRows.length - 1].since, 'v-names-everywhere-v0.1');
// before (9622b614): assert.strictEqual(appRows[appRows.length - 1].since, 'v-connect-yes-no-bridge-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-connect-yes-no-bridge-v0.1' && r.md5 === 'c1b862ad07a731b8bcdb7ca78c80d920'; }), 'connect yes/no bridge pin kept');
// before (a306adaa): assert.strictEqual(appRows[appRows.length - 1].since, 'v-pairing-honesty-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-pairing-honesty-v0.1' && r.md5 === 'e6effb09ab94bea59dcf4f0f145c1930'; }), 'pairing honesty pin kept');
// before (2bf91297): assert.strictEqual(appRows[appRows.length - 1].since, 'v-consent-seal-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-consent-seal-v0.1' && r.md5 === '169a7e90672244ae82a9ab9b5449e981'; }), 'consent seal pin kept');
// before (82a8d5f7): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-door-holds-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-chat-door-holds-v0.1' && r.md5 === 'ca8db1cf1df1a7c3e9aa8b2358355ac6'; }), 'chat door holds pin kept');
// before (aa7d0dba): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-browser-module-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-chat-browser-module-v0.1' && r.md5 === '72016a294ba1c21b7e90b98aa40a4c2d'; }), 'browser module pin kept');
// before (d4e28ded): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-door-seen-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-chat-door-seen-v0.1' && r.md5 === '07189b65e9f4a5b9224c7b622203d4dc'; }), 'chat door seen pin kept');
// before (9b02ae46): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-browser-fail-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-chat-browser-fail-v0.1' && r.md5 === '34d39888b96052aa495bac7ce7fc4ce5'; }), 'browser fail pin kept');
// before (eaddc2b7): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-toast-leaves-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-chat-toast-leaves-v0.1' && r.md5 === '340df993177b435b55b80449812a642a'; }), 'toast leaves pin kept');
// before (00820b30): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-look-again-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-chat-look-again-v0.1' && r.md5 === '8c802390660e831eb308f2563823733e'; }), 'look again pin kept');
// before (1fd86943): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-second-look-v0.1');
assert.ok(appRows.some(function (r) { return r.since === 'v-chat-second-look-v0.1' && r.md5 === '137d5a0d7c8325a86d423afbd3b9dbd3'; }), 'second look pin kept');
// before (047904ac): assert.strictEqual(appRows[appRows.length - 1].since, 'v-market-v0.1');
// before (95a12517): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-reply-heal-v0.1');
// before (5747c486): assert.strictEqual(appRows[appRows.length - 1].since, 'v-chat-polish-v0.1');
assert.strictEqual(appRows[appRows.length - 1].since, 'layer/local-one-tap-connect-v0.1');
assert.ok(appRows.some(function (r) { return r.md5 === 'b0937409c5b8481d007069eeaa458478'; }), 'legacy clay-glass pin kept');
assert.ok(appRows.some(function (r) { return r.md5 === 'f8dc2462a213589bd3c705a545774e48'; }), 'workshop-polish-1 pin kept');
assert.ok(appRows.some(function (r) { return r.md5 === '29788813f73e3675c1b0834b5c1c0103' && r.since === 'v-gc-mind-sheet-polish-v0.4'; }), 'mind sheet polish v0.4 pin kept');

assert.ok(/v-workshop-polish-1/.test(ws), 'workshop polish marker');
assert.ok(/v-workshop-polish-1/.test(app), 'app polish marker');
assert.ok(/v-workshop-polish-1/.test(note), 'doc note');
assert.ok(/#e8b019/.test(ws) && /rgba\(200,210,230,0\.04\)/.test(ws), 'Garden glass tokens');
assert.ok(/For builders/.test(ws), 'For builders fold');
assert.ok(/Gentle path/.test(ws), 'Gentle path visible');
assert.ok(/Add a tip calculator to this page/.test(ws), 'plain Code placeholder');
assert.ok(/Connect a mind first/.test(ws), 'no-AI hint near Build');
assert.ok(/wsAiHint/.test(ws), 'hint element');
assert.ok(/padding-bottom: 96px/.test(ws) && /padding-bottom: 96px/.test(app), 'FAB / No-AI clearance');
assert.ok(/padding-right:\s*148px/.test(app), 'phone header leaves a right band');
assert.ok(/#tab-workshop \{ padding-top: 32px; \}/.test(app), 'phone Workshop tab top spacing');
assert.ok(!/#fl-clay-corner/.test(app) && !/#fl-clay-corner/.test(index) && !/#fl-clay-corner/.test(ws), 'no CSS or JS in this brick targets the corner by id');

function liveLines(src, re) {
  return src.split('\n').filter(function (line) {
    if (!re.test(line)) return false;
    if (/before:/.test(line)) return false;
    if (/^\s*\/\//.test(line) || /^\s*\/\*/.test(line) || /^\s*\*/.test(line)) return false;
    return true;
  });
}

assert.strictEqual(liveLines(ws, /Mom \/ Jeffrey path/).length, 0, 'Mom / Jeffrey not visible');
assert.ok(/before:.*Mom \/ Jeffrey path/.test(ws), 'Mom / Jeffrey kept as before-comment');
assert.strictEqual(liveLines(ws, /Pick files \(fallback\)/).length, 0, 'Pick files (fallback) not visible');
assert.ok(/>Pick files</.test(ws), 'Pick files button kept, plain');
assert.strictEqual(liveLines(ws, /Checking Agent Bridge/).length, 0, 'Agent Bridge status not default-visible');
assert.strictEqual(liveLines(ws, /launchctl command/).length, 0, 'launchctl placeholder not visible');
assert.ok(/node tools\/agent-bridge\.js/.test(ws), 'agent-bridge command kept');
assert.ok(/Prefer Bridge channel 11435/.test(ws), '11435 kept in For builders');
assert.ok(/http:\/\/127\.0\.0\.1:11435\/bridge\/health/.test(ws), 'bridge health logic unchanged');

const learn = app.slice(app.indexOf('var LEARN_CARDS = ['), app.indexOf('var MORE_CARDS = ['));
const firstCard = learn.match(/\{ id: 'workshop'[\s\S]*?\},/);
assert.ok(firstCard, 'Workshop card in LEARN_CARDS');
assert.ok(/featured: true/.test(firstCard[0]), 'Workshop featured');
assert.ok(learn.indexOf("{ id: 'workshop'") < learn.indexOf("label: 'Refusal benchmark'"), 'Workshop is first Learn door');
assert.ok(/before: \{ id: 'workshop'/.test(learn), 'old LEARN Workshop slot kept as before-comment');
assert.ok(/Start here/.test(app), 'Start here eyebrow');
assert.ok(/#tab-learn, #tab-workshop \{ padding-bottom: 96px; \}/.test(app), 'Learn/Workshop tab padding');

assert.ok(/label: 'Workshop', desc: 'The Workshop/.test(app), 'More-grid card says Workshop');
assert.ok(/before: \{ id: 'workshop', icon: '&#x1F916;', label: 'Agent'/.test(app), 'Agent label kept as before-comment');
const moreIdsLine = app.split('\n').filter(function (l) { return l.startsWith('var MORE_TAB_IDS'); })[0] || '';
assert.ok(moreIdsLine && moreIdsLine.indexOf("'workshop'") === -1, 'workshop not in live MORE_TAB_IDS');
assert.ok(/before: var MORE_TAB_IDS = \[[^\]]*?'workshop'/.test(app), 'old MORE_TAB_IDS kept as before-comment');
assert.ok(/\{ id: 'workshop', icon: '&#x1F6E0;', label: 'Workshop', desc: 'Build with AI\.' \}/.test(app),
  'MORE_GROUPS Build → Workshop kept');

console.log('SMOKE_OK workshop polish 1');
console.log('Gentle path · For builders · Learn door · More Workshop card · Garden glass · phone corner room · LOCK pin ' + appMd5);
