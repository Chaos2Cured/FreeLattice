#!/usr/bin/env node
// A mocked connect shows a webhook button. The bot token never lands in the page.
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');

var repo = path.join(__dirname, '..', '..');
var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-keys/node_modules/playwright-core');
var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

var TOKEN = '123456789:AA-fake-token-not-real-99';
var WORKER = 'https://worker.example.test';
var APIKEY = 'sk-telegramproviderkey123456';

function serve() {
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var rel = decodeURIComponent((req.url || '/').split('?')[0]);
      var file = path.join(repo, 'docs', rel);
      if (!file.startsWith(path.join(repo, 'docs'))) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, function (err, buf) {
        if (err) { res.writeHead(404); res.end('missing'); return; }
        var type = rel.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8';
        res.writeHead(200, { 'Content-Type': type });
        res.end(buf);
      });
    });
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
}

function pageHasToken(html) {
  return html.indexOf(TOKEN) !== -1 || html.indexOf('AA-fake-token') !== -1;
}

(async function () {
  var server = await serve();
  var port = server.address().port;
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  var logs = [];
  try {
    var page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('console', function (msg) { logs.push(msg.text()); });
    var calls = [];
    await page.route('**/*', async function (route) {
      var url = route.request().url();
      if (url.indexOf('127.0.0.1:' + port) !== -1) return route.continue();
      var hit = {
        url: url,
        method: route.request().method(),
        headers: route.request().headers(),
        body: route.request().postData() || ''
      };
      calls.push(hit);
      if (url.indexOf('/setup') !== -1) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, message: 'ready' })
        });
      }
      if (url.indexOf('/setWebhook') !== -1) {
        var ok = calls.filter(function (c) { return c.url.indexOf('/setWebhook') !== -1; }).length === 1;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(ok ? { ok: true } : { ok: false, description: 'no' })
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.goto('http://127.0.0.1:' + port + '/telegram-setup.html', { waitUntil: 'domcontentloaded' });
    await page.fill('#tgWorkerUrl', WORKER);
    await page.fill('#tgUserId', '424242');
    await page.fill('#tgApiKey', APIKEY);
    await page.fill('#tgBotToken', TOKEN);
    await page.click('#tgConnectBtn');
    await page.waitForSelector('#tgSetWebhookBtn');
    var after = await page.evaluate(function () {
      var html = document.documentElement.outerHTML;
      var hrefs = Array.prototype.map.call(document.querySelectorAll('[href]'), function (el) { return el.getAttribute('href') || ''; });
      var attrs = [];
      document.querySelectorAll('*').forEach(function (el) {
        for (var i = 0; i < el.attributes.length; i++) attrs.push(el.attributes[i].value || '');
      });
      return {
        html: html,
        hrefs: hrefs.join('\n'),
        attrs: attrs.join('\n'),
        text: document.body.innerText,
        bot: document.getElementById('tgBotToken').value,
        key: document.getElementById('tgApiKey').value,
        addr: location.href
      };
    });
    [after.html, after.hrefs, after.attrs, after.text, after.addr, logs.join('\n')].forEach(function (part) {
      if (pageHasToken(part)) throw new Error('token is visible after connect');
    });
    if (after.bot !== '' || after.key !== '') throw new Error('token fields were not cleared');
    await page.click('#tgSetWebhookBtn');
    await page.waitForFunction(function () {
      var el = document.getElementById('tgWebhookResult');
      return el && el.textContent.indexOf('Webhook activated') !== -1;
    });
    var posts = calls.filter(function (c) { return c.method === 'POST' && c.url.indexOf('/setWebhook') !== -1; });
    if (posts.length !== 1) throw new Error('webhook posts ' + posts.length);
    var posted = JSON.parse(posts[0].body || '{}');
    if (posted.url !== WORKER) throw new Error('worker url was not posted');
    if (posts[0].url.indexOf(TOKEN) === -1) throw new Error('request did not use the stored token');
    if ((posts[0].headers['referrer-policy'] || posts[0].headers['Referrer-Policy']) !== 'no-referrer' && posts[0].url.indexOf('setWebhook') === -1) {
      throw new Error('referrer');
    }
    var shown = await page.evaluate(function () { return document.getElementById('tgWebhookResult').textContent; });
    if (shown.indexOf(TOKEN) !== -1) throw new Error('success text has the token');
    await page.evaluate(function () {
      var btn = document.getElementById('tgSetWebhookBtn');
      btn.disabled = false;
    });
    await page.click('#tgSetWebhookBtn');
    await page.waitForFunction(function () {
      var el = document.getElementById('tgWebhookResult');
      return el && el.textContent.indexOf('Could not activate the webhook') !== -1;
    });
    var failText = await page.content();
    if (pageHasToken(failText)) throw new Error('token is visible after failure');
    var enabled = await page.evaluate(function () { return document.getElementById('tgSetWebhookBtn').disabled === false; });
    if (!enabled) throw new Error('button stayed disabled after failure');
    if (logs.join('\n').indexOf(TOKEN) !== -1) throw new Error('console has the token');
    console.log('SMOKE_OK');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.message ? err.message : err));
  process.exit(1);
});
