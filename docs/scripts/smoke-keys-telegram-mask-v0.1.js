#!/usr/bin/env node
// The Telegram bot token field is a password field. Made-up keys only. No network.
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');

var repo = path.join(__dirname, '..', '..');
var html = fs.readFileSync(path.join(repo, 'docs/telegram-setup.html'), 'utf8');
var live = html.match(/<input type="password" id="tgBotToken" placeholder="123456:ABC-DEF1234ghIkl\.\.\." autocomplete="off">/);
if (!live) {
  console.error('FAIL live bot token input is not a password field');
  process.exit(1);
}
if (!/<input type="password" id="tgApiKey"/.test(html)) {
  console.error('FAIL provider key is not a password field');
  process.exit(1);
}

var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-keys/node_modules/playwright-core');
var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function serve() {
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var rel = decodeURIComponent((req.url || '/').split('?')[0]);
      if (rel === '/') rel = '/telegram-setup.html';
      var file = path.join(repo, 'docs', rel);
      if (!file.startsWith(path.join(repo, 'docs'))) {
        res.writeHead(403); res.end(); return;
      }
      fs.readFile(file, function (err, buf) {
        if (err) { res.writeHead(404); res.end('missing'); return; }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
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
    var page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto('http://127.0.0.1:' + port + '/telegram-setup.html', { waitUntil: 'domcontentloaded' });
    var types = await page.evaluate(function () {
      var bot = document.getElementById('tgBotToken');
      var key = document.getElementById('tgApiKey');
      return {
        bot: bot && bot.type,
        key: key && key.type,
        botId: bot && bot.id,
        placeholder: bot && bot.getAttribute('placeholder'),
        auto: bot && bot.getAttribute('autocomplete')
      };
    });
    if (types.bot !== 'password') throw new Error('bot type ' + types.bot);
    if (types.key !== 'password') throw new Error('provider type ' + types.key);
    if (types.botId !== 'tgBotToken') throw new Error('bot id');
    if (types.placeholder !== '123456:ABC-DEF1234ghIkl...') throw new Error('placeholder');
    if (types.auto !== 'off') throw new Error('autocomplete');
    console.log('SMOKE_OK');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.message ? err.message : err));
  process.exit(1);
});
