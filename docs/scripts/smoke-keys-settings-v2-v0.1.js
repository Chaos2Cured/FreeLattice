#!/usr/bin/env node
// Settings v2 shows key names and saved status. It never shows a key value.
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');

var repo = path.join(__dirname, '..', '..');
var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-keys/node_modules/playwright-core');
var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

var SECRETS = [
  'sk-settingsv2mindkey1234567890',
  'ghp_settingsV2github1234567890abcdEF',
  'hf_settingsv2picturetoken1234567890ab',
  'kn_settingsv2kindroidkey99zz',
  '123456789:AA-settings-v2-bot-token'
];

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
        else if (rel.endsWith('.json')) type = 'application/json';
        else if (rel.endsWith('.css')) type = 'text/css';
        res.writeHead(200, { 'Content-Type': type });
        res.end(buf);
      });
    });
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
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
    var page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.route('**/*', async function (route) {
      var url = route.request().url();
      if (url.indexOf('127.0.0.1:' + port) !== -1) return route.continue();
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.addInitScript(function (secrets) {
      localStorage.setItem('fl_apiKey_enc', 'sealed-' + secrets[0]);
      localStorage.setItem('fl_apiKey', secrets[0]);
      localStorage.setItem('fl_ghToken_enc', 'sealed-' + secrets[1]);
      localStorage.setItem('fl_ghSyncToken', secrets[1]);
      localStorage.setItem('fl_hfToken_enc', 'sealed-' + secrets[2]);
      localStorage.setItem('fl_kindroidConfig', JSON.stringify({ apiKey: secrets[3], aiId: 'kin-1' }));
      localStorage.setItem('fl-telegram-token', secrets[4]);
    }, SECRETS);
    await page.goto('http://127.0.0.1:' + port + '/settings-v2.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#sv2-keys', { state: 'attached' });
    await page.waitForSelector('#sv2-keylist', { state: 'attached' });
    var view = await page.evaluate(function () {
      var keys = document.getElementById('sv2-keys');
      var list = document.getElementById('sv2-keylist');
      return {
        keys: keys ? keys.textContent : '',
        keysHtml: keys ? keys.innerHTML : '',
        list: list ? list.textContent : '',
        listHtml: list ? list.innerHTML : '',
        page: document.documentElement.innerHTML
      };
    });
    if (view.keys.indexOf('Mind key') === -1) throw new Error('mind key name missing');
    if (view.keys.indexOf('saved') === -1) throw new Error('saved status missing');
    if (view.list.indexOf('fl_apiKey_enc') === -1 && view.list.indexOf('fl_apiKey') === -1) {
      throw new Error('builder list has no storage names');
    }
    SECRETS.forEach(function (secret) {
      if (view.keys.indexOf(secret) !== -1 || view.keysHtml.indexOf(secret) !== -1) throw new Error('keys list shows a value');
      if (view.list.indexOf(secret) !== -1 || view.listHtml.indexOf(secret) !== -1) throw new Error('builder list shows a value');
      if (view.page.indexOf(secret) !== -1) throw new Error('page shows a value');
    });
    console.log('SMOKE_OK');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.message ? err.message : err));
  process.exit(1);
});
