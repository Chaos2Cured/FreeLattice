#!/usr/bin/env node
// Google calls send the key in x-goog-api-key. The URL never carries it.
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');

var repo = path.join(__dirname, '..', '..');
var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-keys/node_modules/playwright-core');
var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

var KEY = 'AIzaFakeGoogleKey1234567890abcdef';

function serve() {
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var rel = decodeURIComponent((req.url || '/').split('?')[0]);
      var file = path.join(repo, 'docs', rel);
      if (!file.startsWith(path.join(repo, 'docs'))) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, function (err, buf) {
        if (err) { res.writeHead(404); res.end('missing'); return; }
        var type = 'text/plain';
        if (rel.endsWith('.html')) type = 'text/html; charset=utf-8';
        else if (rel.endsWith('.js')) type = 'text/javascript';
        else if (rel.endsWith('.css')) type = 'text/css';
        else if (rel.endsWith('.json')) type = 'application/json';
        res.writeHead(200, { 'Content-Type': type });
        res.end(buf);
      });
    });
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
}

function waitFor(fn, ms, label) {
  var start = Date.now();
  return new Promise(function (resolve, reject) {
    (function tick() {
      if (fn()) { resolve(); return; }
      if (Date.now() - start > ms) { reject(new Error(label || 'timed out')); return; }
      setTimeout(tick, 100);
    })();
  });
}

function assertClean(hit, key) {
  if (hit.url.indexOf('key=') !== -1) throw new Error('a Google URL still has key=');
  if (hit.url.indexOf(key) !== -1) throw new Error('a Google URL still contains the key');
  if (hit.headers['x-goog-api-key'] !== key) throw new Error('a Google request is missing x-goog-api-key');
}

(async function () {
  var server = await serve();
  var port = server.address().port;
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  try {
    var context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block'
    });
    var page = await context.newPage();
    page.setDefaultTimeout(120000);
    var calls = [];
    var phase = 'app';
    var chalkN = 0;
    await page.route('**/*', async function (route) {
      var url = route.request().url();
      if (url.indexOf('127.0.0.1:' + port) !== -1) return route.continue();
      var hit = {
        url: url,
        method: route.request().method(),
        headers: route.request().headers()
      };
      calls.push(hit);
      if (url.indexOf('generativelanguage.googleapis.com') === -1) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
      var body = JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'hello from the mock' }] } }]
      });
      if (phase === 'chalk' && url.indexOf(':generateContent') !== -1) {
        chalkN += 1;
        if (chalkN === 1) return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: body });
    });

    await page.goto('http://127.0.0.1:' + port + '/app.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#apiKey', { state: 'attached', timeout: 120000 });
    await page.evaluate(function () {
      var skip = document.querySelector('button.fl-welcome-skip');
      if (skip) skip.click();
    });

    var beforeWelcome = calls.length;
    await page.evaluate(function (key) {
      function ensure(id, tag) {
        var el = document.getElementById(id);
        if (!el) {
          el = document.createElement(tag);
          el.id = id;
          document.body.appendChild(el);
        }
        return el;
      }
      var sel = ensure('welcomeProviderSelect', 'select');
      sel.innerHTML = '';
      var opt = document.createElement('option');
      opt.value = 'google';
      opt.textContent = 'Google';
      sel.appendChild(opt);
      sel.value = 'google';
      ensure('welcomeApiKeyInput', 'input').value = key;
      ensure('welcomeTestApiBtn', 'button');
      ensure('welcomeChatArea', 'div');
      ensure('welcomeChatInput', 'input');
      window.welcomeTestApiKey();
    }, KEY);
    await waitFor(function () {
      return calls.slice(beforeWelcome).some(function (c) {
        return c.url.indexOf('/v1beta/models') !== -1 && c.url.indexOf('generateContent') === -1;
      });
    }, 20000, 'welcome test did not call Google');
    await page.evaluate(function (key) {
      window.state.provider = 'google';
      window.state.isLocal = false;
      window.state.apiKey = key;
      var input = document.getElementById('welcomeChatInput');
      input.value = 'hello garden';
      window.welcomeSendChat();
    }, KEY);
    await waitFor(function () {
      return calls.filter(function (c) { return c.url.indexOf(':generateContent') !== -1; }).length >= 1;
    }, 20000, 'welcome chat did not call generateContent');

    var beforeNursery = calls.filter(function (c) { return c.url.indexOf(':generateContent') !== -1; }).length;
    await page.evaluate(function (key) {
      window.state.provider = 'google';
      window.state.isLocal = false;
      window.state.apiKey = key;
      var input = document.getElementById('nurNameInput');
      if (!input) throw new Error('nursery name field missing');
      input.value = 'Lumen';
      window.eval('Nursery.submitName()');
    }, KEY);
    await waitFor(function () {
      return calls.filter(function (c) { return c.url.indexOf(':generateContent') !== -1; }).length >= beforeNursery + 1;
    }, 20000, 'nursery did not call generateContent');

    var beforeVision = calls.filter(function (c) { return c.url.indexOf(':generateContent') !== -1; }).length;
    await page.evaluate(function (key) {
      window.state.provider = 'google';
      window.state.isLocal = false;
      window.state.apiKey = key;
      window.state.model = 'gemini-2.5-flash';
      if (typeof switchTab === 'function') switchTab('canvas');
    }, KEY);
    await page.waitForFunction(function () {
      var canvas = document.getElementById('cvCanvas');
      return canvas && canvas.width > 0;
    }, null, { timeout: 20000 });
    await page.evaluate(function () {
      var btn = document.getElementById('cvCocreateBtn');
      if (!btn) throw new Error('cocreate button missing');
      btn.click();
    });
    await waitFor(function () {
      return calls.filter(function (c) { return c.url.indexOf(':generateContent') !== -1; }).length >= beforeVision + 1;
    }, 20000, 'canvas did not call generateContent');

    var appGoogle = calls.filter(function (c) { return c.url.indexOf('generativelanguage.googleapis.com') !== -1; });
    if (appGoogle.length < 3) throw new Error('expected at least three app Google calls');
    appGoogle.forEach(function (hit) { assertClean(hit, KEY); });
    var contentCalls = appGoogle.filter(function (c) { return c.url.indexOf(':generateContent') !== -1; });
    if (contentCalls.length < 3) throw new Error('expected three generateContent calls from the app');

    calls.length = 0;
    phase = 'chalk';
    chalkN = 0;
    await page.addInitScript(function (key) {
      localStorage.setItem('chalkboard-provider', 'google');
      localStorage.setItem('chalkboard-apikey', key);
    }, KEY);
    await page.goto('http://127.0.0.1:' + port + '/chalkboard.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#chalkCanvas');
    var box = await page.locator('#chalkCanvas').boundingBox();
    if (!box || box.width < 10) throw new Error('chalkboard canvas has no size');
    await page.mouse.move(box.x + 30, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 90, box.y + 70);
    await page.mouse.move(box.x + 140, box.y + 40);
    await page.mouse.up();
    await page.click('#showAiBtn');
    await waitFor(function () {
      return calls.filter(function (c) { return c.url.indexOf(':generateContent') !== -1; }).length >= 2;
    }, 20000, 'chalkboard did not make the 404 fallback call');
    var chalkCalls = calls.filter(function (c) { return c.url.indexOf('generativelanguage.googleapis.com') !== -1; });
    if (chalkCalls.length < 2) throw new Error('expected two chalkboard Google calls');
    chalkCalls.forEach(function (hit) { assertClean(hit, KEY); });
    console.log('SMOKE_OK');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.message ? err.message : err));
  process.exit(1);
});
