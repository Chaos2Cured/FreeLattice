#!/usr/bin/env node
// Local repo notes and the energy list hide keys. Made-up keys. Mocked bridge only.
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');

var repo = path.join(__dirname, '..', '..');
var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-keys/node_modules/playwright-core');
var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

var SK = 'sk-testkey1234567890abcd';
var CUSTOM = 'customKey99ZZ';
var CUT = 'please remember this prompt sk-testkey12';
var KEPT = '[kept on this device]';

function serve(harness) {
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var rel = decodeURIComponent((req.url || '/').split('?')[0]);
      if (harness[rel]) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(harness[rel]);
        return;
      }
      var file = path.join(repo, 'docs', rel);
      if (!file.startsWith(path.join(repo, 'docs')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('missing'); return;
      }
      var type = rel.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8';
      res.writeHead(200, { 'Content-Type': type });
      res.end(fs.readFileSync(file));
    });
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
}

function repoHtml() {
  return '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
    '<div id="tab-chat" class="active"><div class="chat-input-row"></div><div id="chatMessages"></div></div>' +
    '<script>' +
    'window.__calls = []; window.__notes = [];' +
    'window.state = { apiKey: ' + JSON.stringify(SK) + ', chatHistory: [] };' +
    'localStorage.setItem("fl_customEndpoint", JSON.stringify({ url: "http://127.0.0.1:9/v1", model: "m", key: ' + JSON.stringify(CUSTOM) + ' }));' +
    'window.addChatMessage = function (role, content) {' +
    '  var host = document.createElement("div"); host.className = "chat-message " + role;' +
    '  var span = document.createElement("span"); span.className = "msg-content"; span.textContent = content || "";' +
    '  host.appendChild(span); document.getElementById("chatMessages").appendChild(host);' +
    '  window.__messages = window.__messages || []; window.__messages.push({ role: role, content: content || "" });' +
    '  return span;' +
    '};' +
    'window.FLAgentBridge = { status: function () { return Promise.resolve({ up: true }); },' +
    '  fetch: function (url) {' +
    '    window.__bridge = window.__bridge || []; window.__bridge.push(String(url));' +
    '    var u = String(url);' +
    '    var body;' +
    '    if (u.indexOf("/code/read") !== -1) body = { content: "the garden is open\\n" + ' + JSON.stringify(SK) + ' + "\\n" + ' + JSON.stringify(CUSTOM) + ' };' +
    '    else if (u.indexOf("/code/search") !== -1) body = { matches: [{ file: "notes/hello.txt", line: 2, text: "see " + ' + JSON.stringify(SK) + ' + " in the garden" }] };' +
    '    else if (u.indexOf("missing-hide") !== -1) body = { content: "raw " + ' + JSON.stringify(SK) + ' };' +
    '    else body = { content: "ordinary" };' +
    '    if (u.indexOf("pair-me") !== -1) return Promise.resolve({ ok: false, status: 401, text: function () { return Promise.resolve(""); } });' +
    '    return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify(body)); } });' +
    '  },' +
    '  renderPairCard: function (parent) { var n = document.createElement("div"); n.className = "fl-pair-card"; n.textContent = "Pair on this computer"; parent.appendChild(n); }' +
    '};' +
    'window.FreeLattice = { callAI: function (sys, body, opts) { window.__calls.push({ sys: sys || "", body: body || "" }); if (opts && opts.callback) opts.callback("a short reply"); } };' +
    '</script>' +
    '<script src="modules/garden-move-kit.js"></script>' +
    '<script src="modules/backup-keys-home.js"></script>' +
    '<script src="modules/memory-file.js"></script>' +
    '<script src="modules/chat-local-repo.js"></script>' +
    '</body></html>';
}

function energyHtml(withHide) {
  var scripts = withHide
    ? '<script src="modules/garden-move-kit.js"></script><script src="modules/backup-keys-home.js"></script><script src="modules/memory-file.js"></script>'
    : '';
  return '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
    '<div id="tab-chat" class="active"><div class="chat-input-row"><button id="flChatAddBtn" type="button">+</button></div></div>' +
    '<script>' +
    'window.state = { apiKey: ' + JSON.stringify(SK) + ', chatHistory: [] };' +
    'localStorage.setItem("fl_customEndpoint", JSON.stringify({ url: "http://127.0.0.1:9/v1", model: "m", key: ' + JSON.stringify(CUSTOM) + ' }));' +
    'localStorage.setItem("fl_hwTempReplies", JSON.stringify([{ at: 1, words: ' + JSON.stringify(CUT) + ', joules: 3.5, energySource: "CPU", peakC: 41, tokens: 8, seconds: 1.5, local: true }]));' +
    'window.FLSignalReport = { _internal: { attempts: [] } };' +
    'window.__bus = {};' +
    'window.LatticeEvents = { on: function (name, fn) { window.__bus[name] = fn; }, emit: function (name, payload) { if (window.__bus[name]) window.__bus[name](payload); } };' +
    '</script>' + scripts +
    '<script src="modules/chat-hw-temperature.js"></script>' +
    '</body></html>';
}

(async function () {
  if (CUT.length !== 40) throw new Error('cut length ' + CUT.length);
  var server = await serve({
    '/harness-repo.html': repoHtml(),
    '/harness-energy.html': energyHtml(true),
    '/harness-bare.html': energyHtml(false)
  });
  var port = server.address().port;
  var origin = 'http://127.0.0.1:' + port;
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  try {
    var context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.route('**/*', async function (route) {
      var url = route.request().url();
      if (url.indexOf(origin) === 0) return route.continue();
      if (url.indexOf('/machine/temperature') !== -1) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            readings: [{ kind: 'cpu', label: 'CPU', celsius: 42, source: 'test' }],
            power: { watts: 10, source: 'test', label: 'CPU package' }
          })
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    var page = await context.newPage();
    await page.goto(origin + '/harness-repo.html', { waitUntil: 'load' });
    await page.waitForFunction(function () { return window.FLChatLocalRepo && window.FLMemoryFile; });
    await page.evaluate(function () {
      window.addChatMessage('assistant', 'Looking.\n[FL_LOCAL_READ: notes/hello.txt]');
    });
    await page.waitForFunction(function () { return window.__calls.length >= 1; });
    var read = await page.evaluate(function () {
      var note = document.querySelector('.fl-local-repo-note');
      var span = document.querySelector('.msg-content');
      return {
        note: note ? note.textContent : '',
        messages: (window.__messages || []).map(function (m) { return m.content; }).join('\n'),
        call: window.__calls.map(function (c) { return c.sys + '\n' + c.body; }).join('\n'),
        attr: span ? (span.dataset.flLocalRepoDone || '') : ''
      };
    });
    [read.note, read.messages, read.call, read.attr].forEach(function (part) {
      if (part.indexOf(SK) !== -1 || part.indexOf(CUSTOM) !== -1) throw new Error('read leaked a key');
    });
    if (read.note.indexOf('the garden is open') === -1 && read.call.indexOf('the garden is open') === -1 && read.messages.indexOf('the garden is open') === -1) {
      throw new Error('ordinary file text missing');
    }
    if (!/^[0-9a-f]+$/.test(read.attr)) throw new Error('reply attribute is not a hash');
    if (read.attr.indexOf('Looking') !== -1) throw new Error('reply text sits in the attribute');
    await page.evaluate(function (sk) {
      window.addChatMessage('assistant', '[FL_LOCAL_SEARCH: find ' + sk + ' in the garden]');
    }, SK);
    await page.waitForFunction(function () {
      return document.querySelectorAll('.fl-local-repo-note').length >= 2;
    });
    var search = await page.evaluate(function (sk) {
      var notes = Array.prototype.map.call(document.querySelectorAll('.fl-local-repo-note'), function (n) { return n.textContent; });
      return { notes: notes.join('\n'), leaked: notes.join('\n').indexOf(sk) !== -1 };
    }, SK);
    if (search.leaked) throw new Error('search note shows the key');
    if (search.notes.indexOf(KEPT) === -1) throw new Error('search note did not hide the key');
    await page.evaluate(function () {
      window.FLMemoryFile = null;
      window.FLBackupKeysHome = null;
      window.addChatMessage('assistant', '[FL_LOCAL_READ: pair-me.txt]');
    });
    await page.waitForFunction(function () {
      return document.body.innerText.indexOf('Key hiding could not load') !== -1;
    });
    var blocked = await page.evaluate(function (sk) {
      var text = document.body.innerText;
      return { text: text, calls: window.__calls.length, pair: !!document.querySelector('.fl-pair-card') };
    }, SK);
    if (blocked.text.indexOf(SK) !== -1) throw new Error('unhidden file text was shown');
    if (!blocked.pair) throw new Error('pairing card missing');

    var energy = await context.newPage();
    await energy.goto(origin + '/harness-energy.html', { waitUntil: 'load' });
    await energy.waitForSelector('#flTempChip');
    await energy.click('#flTempChip');
    await energy.waitForFunction(function (cut) {
      var host = document.getElementById('flTempCardRecent');
      return host && host.textContent && host.textContent.indexOf(cut) === -1 && host.textContent.indexOf('\u2026') === -1;
    }, CUT);
    await energy.evaluate(function (sk) {
      window.state.chatHistory.push({ role: 'user', content: sk + ' hello ordinary garden words' });
      window.LatticeEvents.emit('aiCallStarted');
      window.FLSignalReport._internal.attempts.push({ ts: Date.now(), ollamaTiming: { eval_count: 12 }, isLocal: true });
      window.LatticeEvents.emit('aiCallComplete');
      window.state.chatHistory.push({ role: 'user', content: 'ordinary garden words stay here' });
      window.LatticeEvents.emit('aiCallStarted');
      window.FLSignalReport._internal.attempts.push({ ts: Date.now(), ollamaTiming: { eval_count: 9 }, isLocal: false });
      window.LatticeEvents.emit('aiCallComplete');
    }, SK);
    await energy.waitForTimeout(22000);
    await energy.click('#flTempChip').catch(function () {});
    var listed = await energy.evaluate(function () {
      return {
        recent: (document.getElementById('flTempCardRecent') || {}).textContent || '',
        stored: localStorage.getItem('fl_hwTempReplies') || ''
      };
    });
    if (listed.recent.indexOf(SK) !== -1 || listed.stored.indexOf(SK) !== -1) throw new Error('energy list stored a key');
    if (listed.recent.indexOf('sk-testkey12') !== -1 || listed.stored.indexOf('sk-testkey12') !== -1) throw new Error('energy list stored a cut key');
    if (listed.recent.indexOf('ordinary garden words stay') === -1 && listed.stored.indexOf('ordinary garden words stay') === -1) {
      throw new Error('ordinary prompt missing');
    }
    if (listed.recent.indexOf(KEPT) === -1 && listed.stored.indexOf(KEPT) === -1 && listed.stored.indexOf('Prompt kept on this device') === -1) {
      throw new Error('hidden prompt missing');
    }
    if (listed.stored.indexOf('"tokens"') === -1 || listed.stored.indexOf('"seconds"') === -1) throw new Error('readings missing');
    await energy.click('#flTempCardClear');
    var cleared = await energy.evaluate(function () { return localStorage.getItem('fl_hwTempReplies'); });
    if (cleared !== '[]') throw new Error('clear left ' + cleared);
    await energy.waitForTimeout(500);
    var still = await energy.evaluate(function () { return localStorage.getItem('fl_hwTempReplies'); });
    if (still !== '[]') throw new Error('a late hide restored a row');

    var bare = await context.newPage();
    await bare.goto(origin + '/harness-bare.html', { waitUntil: 'load' });
    await bare.evaluate(function (sk) {
      window.state.chatHistory.push({ role: 'user', content: sk + ' hello ordinary garden words' });
      window.LatticeEvents.emit('aiCallStarted');
      window.LatticeEvents.emit('aiCallComplete');
    }, SK);
    await bare.waitForTimeout(22000);
    var fallback = await bare.evaluate(function () { return localStorage.getItem('fl_hwTempReplies') || ''; });
    if (fallback.indexOf(SK) !== -1) throw new Error('fallback stored the prompt');
    if (fallback.indexOf('Prompt kept on this device') === -1) throw new Error('fallback words missing');
    console.log('SMOKE_OK');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.message ? err.message : err));
  process.exit(1);
});
