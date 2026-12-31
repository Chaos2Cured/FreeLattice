#!/usr/bin/env node
'use strict';
// One update control in Chat. The label is the live cache name, never the shown 5.79.45.
// The page never opens the Quiet tab. A service worker may precache the app shell.

var fs = require('fs');
var path = require('path');
var http = require('http');
var crypto = require('crypto');

var repo = path.join(__dirname, '..', '..');
var port = Number(process.env.FL_ONE_NEWEST_PORT || 9477);

function fail(msg) {
  console.error('FAIL ' + msg);
  process.exit(1);
}

function read(rel) {
  return fs.readFileSync(path.join(repo, rel));
}

var app = read('docs/app.html');
var index = read('index.html');
if (!app.equals(index)) fail('docs/app.html and index.html differ');
var appText = app.toString('utf8');
var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
if (autonomy !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');
// before (2fea566a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (65073206): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (b8ab1e10): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (d1073be1): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (278a4d66): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (3382578a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (7f9b6ae8): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (70a96fe4): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (79454de3): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (9ab5847b): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
// before (b31ab882): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(read('sw.js').toString('utf8'))) fail('root cache');
if (!read('sw.js').equals(read('docs/sw.js'))) fail('workers differ');
if (appText.indexOf("const FL_VERSION = '5.79.45'") === -1) fail('FL_VERSION moved');
var versionJson = JSON.parse(read('docs/version.json').toString('utf8'));
if (versionJson.version !== '5.79.45') fail('version.json ' + versionJson.version);
if (appText.indexOf('id="flCurrentVersion">5.79.45<') === -1) fail('about version moved');
if (appText.indexOf('id="flChatGetNewest"') === -1) fail('header id text lost');
var headerNeedle = '<button type="button" id="flChatGetNewest"';
var headerAt = appText.indexOf(headerNeedle);
if (headerAt === -1) fail('header button text lost');
if (appText.indexOf(headerNeedle, headerAt + headerNeedle.length) !== -1) fail('header button appears twice');
if (appText.slice(Math.max(0, headerAt - 40), headerAt).indexOf('<!--') === -1) fail('header button is still live');
if (appText.indexOf('id="flChatUpdateCheck"') === -1) fail('update check missing');
if (appText.indexOf('onclick="flChatAskNewest()"') === -1) fail('update check lost its call');
if (appText.indexOf('id="flChatUpdateDo"') === -1) fail('refresh missing');
if (appText.indexOf('Chats and the vault stay on this browser.') === -1) fail('vault note missing');
var fnStart = appText.indexOf('function setAboutVersion()');
var fnEnd = appText.indexOf('function flChatAskNewest()');
if (fnStart === -1 || fnEnd < fnStart) fail('setAboutVersion missing');
var fnBody = appText.slice(fnStart, fnEnd);
if (fnBody.indexOf('caches.keys') === -1) fail('label does not read caches.keys');
var chatPart = fnBody.slice(fnBody.indexOf('// before (242d1dbd):'));
var liveChat = chatPart.split('\n').filter(function (line) { return line.indexOf('// before (') === -1; }).join('\n');
if (liveChat.indexOf('FL_VERSION') !== -1) fail('chat label still reads FL_VERSION');
if (fnBody.indexOf('\u2014') !== -1) fail('em dash in the label function');
try { new Function(fnBody); }
catch (err) { fail('setAboutVersion syntax ' + err.message); }

function contentType(file) {
  var ext = path.extname(file);
  if (ext === '.js') return 'text/javascript';
  if (ext === '.css') return 'text/css';
  if (ext === '.html') return 'text/html';
  if (ext === '.json') return 'application/json';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.mp3') return 'audio/mpeg';
  return 'application/octet-stream';
}

function serve(dir) {
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var urlPath = decodeURIComponent(String(req.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/app.html';
      var file = path.normalize(path.join(dir, urlPath));
      if (file.indexOf(dir) !== 0) {
        res.statusCode = 403;
        res.end('no');
        return;
      }
      fs.readFile(file, function (err, buf) {
        if (err) {
          res.statusCode = 404;
          res.end('missing');
          return;
        }
        res.setHeader('content-type', contentType(file));
        res.end(buf);
      });
    });
    server.listen(port, '127.0.0.1', function () { resolve(server); });
  });
}

function quietDocument(url, type) {
  var lower = String(url || '').toLowerCase();
  return type === 'document' && (lower.indexOf('quiet') !== -1 || lower.indexOf('sophia') !== -1);
}

(async function () {
  var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-149/node_modules/playwright-core');
  var server = await serve(path.join(repo, 'docs'));
  var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  var base = 'http://127.0.0.1:' + port;

  async function openChat(sw) {
    var context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: sw
    });
    await context.route('**/*', function (route) {
      var url = route.request().url();
      if (quietDocument(url, route.request().resourceType())) return route.abort();
      if (url.indexOf(base) !== 0) return route.abort();
      return route.continue();
    });
    var page = await context.newPage();
    var errors = [];
    page.on('pageerror', function (err) { errors.push(String(err)); });
    await page.goto(base + '/app.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
    var skip = page.locator('button.fl-welcome-skip');
    try {
      await skip.first().waitFor({ state: 'visible', timeout: 12000 });
      await skip.first().click();
      await page.waitForTimeout(400);
    } catch (err) {}
    await page.waitForFunction(function () { return typeof window.switchTab === 'function'; }, null, { timeout: 20000 });
    await page.evaluate(function () { window.switchTab('chat'); });
    return { context: context, page: page, errors: errors };
  }

  var live = await openChat('allow');
  await live.page.waitForFunction(function () {
    var btn = document.getElementById('flChatUpdateCheck');
    // before (2fea566a): return btn && btn.textContent === 'Version v5.79.76. Get the newest';
    // before (65073206): return btn && btn.textContent === 'Version v5.79.77. Get the newest';
    // before (b8ab1e10): return btn && btn.textContent === 'Version v5.79.78. Get the newest';
    // before (d1073be1): return btn && btn.textContent === 'Version v5.79.79. Get the newest';
    // before (278a4d66): return btn && btn.textContent === 'Version v5.79.80. Get the newest';
    // before (3382578a): return btn && btn.textContent === 'Version v5.79.81. Get the newest';
    // before (7f9b6ae8): return btn && btn.textContent === 'Version v5.79.82. Get the newest';
    // before (70a96fe4): return btn && btn.textContent === 'Version v5.79.83. Get the newest';
    // before (79454de3): return btn && btn.textContent === 'Version v5.79.84. Get the newest';
    // before (9ab5847b): return btn && btn.textContent === 'Version v5.79.85. Get the newest';
    // before (b31ab882): return btn && btn.textContent === 'Version v5.79.86. Get the newest';
    return btn && btn.textContent === 'Version v5.79.87. Get the newest';
  }, null, { timeout: 30000 });
  var row = await live.page.evaluate(function () {
    var btn = document.getElementById('flChatUpdateCheck');
    var header = document.querySelector('.chat-section-title');
    var icons = header ? header.querySelectorAll('.chat-header-icon-btn') : [];
    var iconRows = [];
    var i;
    for (i = 0; i < icons.length; i++) {
      var r = icons[i].getBoundingClientRect();
      var style = window.getComputedStyle(icons[i]);
      iconRows.push({
        label: icons[i].getAttribute('aria-label') || '',
        x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        opacity: style.opacity,
        display: style.display,
        visibility: style.visibility
      });
    }
    var br = btn.getBoundingClientRect();
    var about = document.getElementById('flCurrentVersion');
    return {
      text: btn.textContent,
      onclick: btn.getAttribute('onclick') || '',
      h: Math.round(br.height),
      headerGone: !document.getElementById('flChatGetNewest'),
      headerText: header ? header.textContent : '',
      about: about ? about.textContent : '',
      refresh: !!document.getElementById('flChatUpdateDo'),
      note: (document.querySelector('.fl-chat-update-note') || {}).textContent || '',
      icons: iconRows,
      quiet: !!document.querySelector('#tab-quiet.tab-content.active, #tab-quiet.active')
    };
  });
  // before (2fea566a): if (row.text !== 'Version v5.79.76. Get the newest') fail('label ' + row.text);
  // before (65073206): if (row.text !== 'Version v5.79.77. Get the newest') fail('label ' + row.text);
  // before (b8ab1e10): if (row.text !== 'Version v5.79.78. Get the newest') fail('label ' + row.text);
  // before (d1073be1): if (row.text !== 'Version v5.79.79. Get the newest') fail('label ' + row.text);
  // before (278a4d66): if (row.text !== 'Version v5.79.80. Get the newest') fail('label ' + row.text);
  // before (3382578a): if (row.text !== 'Version v5.79.81. Get the newest') fail('label ' + row.text);
  // before (7f9b6ae8): if (row.text !== 'Version v5.79.82. Get the newest') fail('label ' + row.text);
  // before (70a96fe4): if (row.text !== 'Version v5.79.83. Get the newest') fail('label ' + row.text);
  // before (79454de3): if (row.text !== 'Version v5.79.84. Get the newest') fail('label ' + row.text);
  // before (9ab5847b): if (row.text !== 'Version v5.79.85. Get the newest') fail('label ' + row.text);
  // before (b31ab882): if (row.text !== 'Version v5.79.86. Get the newest') fail('label ' + row.text);
  if (row.text !== 'Version v5.79.87. Get the newest') fail('label ' + row.text);
  if (row.onclick !== 'flChatAskNewest()') fail('onclick ' + row.onclick);
  if (row.h < 44) fail('height ' + row.h);
  if (!row.headerGone) fail('header button still in the page');
  if (row.headerText.indexOf('Get the newest FreeLattice') !== -1) fail('header still shows the update text');
  if (row.about !== '5.79.45') fail('about ' + row.about);
  if (!row.refresh) fail('refresh control missing');
  if (row.note.indexOf('Chats and the vault stay on this browser.') === -1) fail('note ' + row.note);
  if (row.quiet) fail('quiet tab open');
  if (row.icons.length < 4) fail('header icons ' + row.icons.length);
  row.icons.forEach(function (icon) {
    if (icon.visibility === 'hidden' || icon.display === 'none') fail('icon hidden ' + icon.label);
    if (!(parseFloat(icon.opacity) > 0)) fail('icon opacity ' + icon.label);
    if (icon.w < 32 || icon.h < 32) fail('icon size ' + icon.label + ' ' + icon.w + 'x' + icon.h);
  });
  await live.page.evaluate(function () {
    var toast = document.getElementById('toast');
    FlUpdater.check = function () {
      window.__flNewestChecked = true;
      if (toast) toast.textContent = 'You are running the latest version.';
    };
  });
  await live.page.click('#flChatUpdateCheck');
  try {
    await live.page.waitForFunction(function () {
      var line = document.getElementById('flChatUpdateRefresh');
      var again = document.getElementById('flChatUpdateDo');
      return window.__flNewestChecked && line && line.hidden === false && again && again.textContent.indexOf('Refresh FreeLattice') !== -1;
    }, null, { timeout: 5000 });
  } catch (err) {
    var dump = await live.page.evaluate(function () {
      var line = document.getElementById('flChatUpdateRefresh');
      var toast = document.getElementById('toast');
      return {
        checked: !!window.__flNewestChecked,
        hidden: line ? line.hidden : 'missing',
        toast: toast ? toast.textContent : 'missing'
      };
    });
    fail('refresh line ' + JSON.stringify(dump));
  }

  await live.page.evaluate(async function () {
    await caches.open('freelattice-v5.79.9');
    await caches.open('freelattice-v5.79.100');
  });
  await live.page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await live.page.waitForFunction(function () { return typeof window.switchTab === 'function'; }, null, { timeout: 20000 });
  await live.page.evaluate(function () { window.switchTab('chat'); });
  await live.page.waitForFunction(function () {
    var btn = document.getElementById('flChatUpdateCheck');
    return btn && btn.textContent === 'Version v5.79.100. Get the newest';
  }, null, { timeout: 20000 });
  if (live.errors.length) fail('page error ' + live.errors[0]);
  await live.context.close();

  var bare = await openChat('block');
  await bare.page.waitForTimeout(1500);
  var bareText = await bare.page.evaluate(function () {
    var btn = document.getElementById('flChatUpdateCheck');
    return btn ? btn.textContent : '';
  });
  if (bareText !== 'Get the newest') fail('no-cache label ' + bareText);
  if (bareText.indexOf('5.79.45') !== -1) fail('fell back to FL_VERSION');
  if (bare.errors.length) fail('bare page error ' + bare.errors[0]);
  await bare.context.close();
  await browser.close();
  server.close();
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  console.log(JSON.stringify({ label: row.text, height: row.h, icons: row.icons, highest: '5.79.100', bare: bareText }));
  console.log('SMOKE_OK chat one newest v0.1');
  process.exit(0);
})().catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
