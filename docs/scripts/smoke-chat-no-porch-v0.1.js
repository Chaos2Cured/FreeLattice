#!/usr/bin/env node
// NEXT-5: the Begin here line leaves the Chat controls and sits at the top of Connect Play.
// Display only. It does not open the Quiet tab and it does not read a Quiet Room or Sophia file.
'use strict';

var fs = require('fs');
var path = require('path');
var http = require('http');
var crypto = require('crypto');

var repo = path.join(__dirname, '..', '..');
var port = Number(process.env.FL_PORCH_PORT || 9507);
var words = 'Begin here: Install, then Bridge, then Yes, help, then pick a mind.';
var moreWords = words + ' Connect is the first card.';

function fail(msg) {
  console.error('FAIL ' + msg);
  process.exit(1);
}

function read(rel) {
  return fs.readFileSync(path.join(repo, rel));
}

function md5(buf) {
  return crypto.createHash('md5').update(buf).digest('hex');
}

var app = read('docs/app.html');
var index = read('index.html');
if (!app.equals(index)) fail('docs/app.html and index.html differ');
if (!read('sw.js').equals(read('docs/sw.js'))) fail('workers differ');
if (md5(read('docs/library/AUTONOMY.md')) !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');
// before (3382578a): if (md5(read('docs/modules/chat-polish.js')) !== '5462f19b76ba9141668d1bcd101596d0') fail('chat-polish.js changed');
// before (3382578a): if (md5(read('docs/modules/chat-polish.js')) !== '17caef2da57521fcacf063b909217881') fail('chat-polish.js changed');
if (md5(read('docs/modules/chat-polish.js')) !== '4f7366fa576471293ee66cc382e23366') fail('chat-polish.js changed');
// before (278a4d66): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (3382578a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (7f9b6ae8): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (70a96fe4): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (79454de3): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (9ab5847b): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (b31ab882): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(read('sw.js').toString('utf8'))) fail('cache');
if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(read('sw.js').toString('utf8'))) fail('cache');
if (read('sw.js').toString('utf8').indexOf("// before (d1073be1): const CACHE_NAME = 'freelattice-v5.79.79';") === -1) fail('cache before comment');
var appText = app.toString('utf8');
if (appText.indexOf("const FL_VERSION = '5.79.45'") === -1) fail('FL_VERSION');
if (JSON.parse(read('docs/version.json').toString('utf8')).version !== '5.79.45') fail('version.json');
if (appText.indexOf('id="flCurrentVersion">5.79.45<') === -1) fail('about');

var bare = appText.replace(/<!--[\s\S]*?-->/g, '');
var porchRe = /<p class="fl-also-porch v-tree-love-connect-v0\.1" id="fl-chat-connect-porch" data-marker="v-tree-love-connect-v0\.1">Begin here: Install, then Bridge, then Yes, help, then pick a mind\.<\/p>/g;
var porchHits = bare.match(porchRe) || [];
if (porchHits.length !== 1) fail('live porch count ' + porchHits.length);
if (appText.indexOf('before (d1073be1): <p class="fl-also-porch v-tree-love-connect-v0.1" id="fl-chat-connect-porch"') === -1) fail('old porch line not kept');
var panelAt = bare.indexOf('<div id="fl-connect-play-panel"');
var welcomeAt = bare.indexOf('<div data-play="welcome">', panelAt);
var porchAt = bare.indexOf('id="fl-chat-connect-porch"', panelAt);
if (panelAt < 0 || welcomeAt < 0 || porchAt < 0 || porchAt > welcomeAt) fail('porch is not before welcome');
var openP = bare.lastIndexOf('<p', porchAt);
var gap = bare.slice(bare.indexOf('>', panelAt) + 1, openP);
if (/<[a-zA-Z]/.test(gap)) fail('porch is not the first element in the panel');
if (bare.indexOf('id="fl-more-connect-porch"') === -1) fail('more porch missing');
if (bare.indexOf('id="fl-also-porch"') === -1) fail('connect shelf porch missing');
if (appText.indexOf('>' + moreWords + '</p>') === -1) fail('more words');
if (appText.indexOf('id="fl-also-porch">' + words + '</p>') === -1) fail('shelf words');
if (bare.indexOf('id="fl-chat-connect-porch"') < panelAt) fail('a live porch still sits under the Chat controls');

var lock = JSON.parse(read('docs/library/LOCK_MANIFEST_v0.1.json').toString('utf8'));
['sw.js', 'docs/sw.js'].forEach(function (rel) {
  if (lock.files[rel].slice(-1)[0].md5 !== md5(read(rel))) fail(rel + ' lock row');
});
if (lock.files['docs/app.html'].slice(-1)[0].md5 !== md5(app)) fail('app lock row');
if (lock.files['index.html'].slice(-1)[0].md5 !== md5(index)) fail('index lock row');
if (lock.files['sw.js'].slice(-2)[0].md5 !== '40625d00c45ce4a35859a58a5b349ff9') fail('old worker row rewritten');

function contentType(file) {
  var ext = path.extname(file);
  if (ext === '.js') return 'text/javascript';
  if (ext === '.css') return 'text/css';
  if (ext === '.html') return 'text/html';
  if (ext === '.json') return 'application/json';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.png') return 'image/png';
  return 'application/octet-stream';
}

function blockedPath(urlPath) {
  var lower = String(urlPath || '').toLowerCase();
  return lower.indexOf('quiet') !== -1 || lower.indexOf('sophia') !== -1;
}

function serve(dir) {
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var urlPath = decodeURIComponent(String(req.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/app.html';
      if (blockedPath(urlPath)) {
        res.statusCode = 403;
        res.end('blocked');
        return;
      }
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
        res.setHeader('cache-control', 'no-store');
        res.end(buf);
      });
    });
    server.listen(port, '127.0.0.1', function () { resolve(server); });
  });
}

function rectOf(el) {
  if (!el || !el.getBoundingClientRect) return null;
  var b = el.getBoundingClientRect();
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
}

(async function () {
  var server = await serve(path.join(repo, 'docs'));
  var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-149/node_modules/playwright-core');
  var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  var base = 'http://127.0.0.1:' + port;
  var sizes = [
    { name: '390x844', width: 390, height: 844 },
    { name: '390x420', width: 390, height: 420 },
    { name: '1280x800', width: 1280, height: 800 }
  ];
  var shotDir = '/tmp/fl-porch-shots';
  fs.mkdirSync(shotDir, { recursive: true });
  var i;
  for (i = 0; i < sizes.length; i++) {
    var size = sizes[i];
    var context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      serviceWorkers: 'block'
    });
    await context.route('**/*', function (route) {
      var url = route.request().url();
      if (blockedPath(url)) return route.abort();
      if (url.indexOf(base) !== 0) return route.abort();
      return route.continue();
    });
    var page = await context.newPage();
    page.on('pageerror', function (err) {
      var text = String(err);
      if (text.toLowerCase().indexOf('quiet') !== -1 || text.toLowerCase().indexOf('sophia') !== -1) return;
    });
    await page.goto(base + '/app.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(800);
    await page.evaluate(function () {
      var btn = document.querySelector('button.fl-welcome-skip');
      if (btn) btn.click();
      document.documentElement.style.scrollBehavior = 'auto';
      var box = document.getElementById('chatMessages');
      if (box && box.style) box.style.setProperty('scroll-behavior', 'auto', 'important');
      if (typeof window.switchTab === 'function') window.switchTab('chat');
    });
    await page.waitForTimeout(400);
    await page.mouse.click(4, 4);
    await page.waitForTimeout(200);
    var closed = await page.evaluate(function () {
      function painted(el) {
        var node = el;
        while (node && node.nodeType === 1) {
          var style = window.getComputedStyle(node);
          if (style.display === 'none' || style.visibility === 'hidden') return false;
          if (node.hasAttribute && node.hasAttribute('hidden')) return false;
          node = node.parentElement;
        }
        var b = el.getBoundingClientRect();
        return b.width > 2 && b.height > 2;
      }
      var porch = document.getElementById('fl-chat-connect-porch');
      var panel = document.getElementById('fl-connect-play-panel');
      var hidden = !porch || !painted(porch);
      var visibleText = [];
      document.querySelectorAll('p').forEach(function (el) {
        if (!painted(el)) return;
        var t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (t.indexOf('Begin here: Install') !== -1) visibleText.push(el.id || el.tagName);
      });
      return {
        hidden: hidden,
        panelHidden: !!(panel && panel.hidden),
        first: panel && panel.firstElementChild ? panel.firstElementChild.id : '',
        visibleText: visibleText,
        words: porch ? porch.textContent : ''
      };
    });
    if (!closed.hidden || !closed.panelHidden) fail(size.name + ' porch still showing while Connect is closed ' + JSON.stringify(closed));
    if (closed.visibleText.length) fail(size.name + ' Begin here is visible in Chat ' + closed.visibleText.join(','));
    if (closed.words !== words) fail(size.name + ' words ' + closed.words);
    if (closed.first !== 'fl-chat-connect-porch') fail(size.name + ' first child ' + closed.first);
    await page.screenshot({ path: path.join(shotDir, 'keep-next5-' + size.name + '-chat-closed.png') });
    var chip = page.locator('#fl-connect-play-toggle');
    await chip.scrollIntoViewIfNeeded();
    await page.evaluate(function () {
      document.documentElement.style.scrollBehavior = 'auto';
    });
    await chip.click();
    await page.waitForTimeout(500);
    var open = await page.evaluate(function (expect) {
      var porch = document.getElementById('fl-chat-connect-porch');
      var panel = document.getElementById('fl-connect-play-panel');
      var b = porch.getBoundingClientRect();
      var p = panel.getBoundingClientRect();
      var style = window.getComputedStyle(porch);
      return {
        first: panel.firstElementChild && panel.firstElementChild.id,
        words: porch.textContent,
        hidden: porch.closest && !!porch.closest('[hidden]'),
        display: style.display,
        rect: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) },
        panel: { x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.width), h: Math.round(p.height) },
        welcome: (panel.querySelector('[data-play="welcome"] p') || {}).textContent || ''
      };
    }, words);
    if (open.first !== 'fl-chat-connect-porch') fail(size.name + ' open first ' + open.first);
    if (open.words !== words) fail(size.name + ' open words');
    if (open.hidden || open.display === 'none' || open.rect.h < 10) fail(size.name + ' porch not shown ' + JSON.stringify(open));
    if (open.rect.y < -2 || open.rect.y + open.rect.h > size.height + 2) fail(size.name + ' porch off the screen ' + JSON.stringify(open.rect));
    if (open.welcome.indexOf('You choose every step') === -1) fail(size.name + ' welcome missing');
    console.log(size.name + ' porch ' + open.rect.x + ',' + open.rect.y + ' ' + open.rect.w + 'x' + open.rect.h + ' panel ' + open.panel.x + ',' + open.panel.y + ' ' + open.panel.w + 'x' + open.panel.h);
    await page.screenshot({ path: path.join(shotDir, 'keep-next5-' + size.name + '-connect-panel.png') });
    var notNow = page.locator('#fl-connect-play-panel [data-play="welcome"] button[onclick="flPlayNotNow()"]');
    await notNow.click();
    await page.waitForTimeout(250);
    var after = await page.evaluate(function () {
      var panel = document.getElementById('fl-connect-play-panel');
      return !!(panel && panel.hidden);
    });
    if (!after) fail(size.name + ' Not now left the panel open');
    await page.evaluate(function () {
      if (typeof window.switchTab === 'function') window.switchTab('more');
    });
    await page.waitForTimeout(200);
    var more = await page.evaluate(function (expect) {
      var el = document.getElementById('fl-more-connect-porch');
      var b = el.getBoundingClientRect();
      return { text: el ? el.textContent : '', w: Math.round(b.width), h: Math.round(b.height) };
    }, moreWords);
    if (more.text !== moreWords || more.h < 10) fail(size.name + ' more porch ' + JSON.stringify(more));
    await page.evaluate(function () {
      if (typeof window.switchTab === 'function') window.switchTab('connect');
    });
    await page.waitForTimeout(200);
    var shelf = await page.evaluate(function (expect) {
      var el = document.getElementById('fl-also-porch');
      var yes = document.querySelector('#tab-connect button');
      var b = el.getBoundingClientRect();
      return { text: el ? el.textContent : '', w: Math.round(b.width), h: Math.round(b.height), yes: yes ? yes.textContent : '' };
    }, words);
    if (shelf.text !== words || shelf.h < 10) fail(size.name + ' shelf porch ' + JSON.stringify(shelf));
    await context.close();
  }
  await browser.close();
  server.close();
  console.log('SMOKE_OK smoke-chat-no-porch-v0.1');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
