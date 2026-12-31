#!/usr/bin/env node
// The LP toast and the three phone buttons stay off Chat's controls and replies.
// Display only. It does not open the Quiet tab and it does not read a Quiet Room or Sophia file.
'use strict';

var fs = require('fs');
var path = require('path');
var http = require('http');
var crypto = require('crypto');

var repo = path.join(__dirname, '..', '..');
var port = Number(process.env.FL_OVERLAY_PORT || 9489);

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
if (!read('sw.js').equals(read('docs/sw.js'))) fail('workers differ');
var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
if (autonomy !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');
// before (d1073be1): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (278a4d66): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (3382578a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (7f9b6ae8): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (70a96fe4): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (79454de3): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (9ab5847b): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (b31ab882): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(read('sw.js').toString('utf8'))) fail('cache');
if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(read('sw.js').toString('utf8'))) fail('cache');
var appText = app.toString('utf8');
if (appText.indexOf("const FL_VERSION = '5.79.45'") === -1) fail('FL_VERSION');
var polish = read('docs/modules/chat-polish.js').toString('utf8');
if (polish.indexOf('flPolishFabDock') === -1 || polish.indexOf('flPolishToastSlot') === -1) fail('dock or slot missing');
if (polish.indexOf('function canBuild') === -1) fail('stub guard missing');
polish.split('\n').forEach(function (line, i) {
  if (line.indexOf("-400px") !== -1 && line.trim().indexOf('//') !== 0) fail('toast still parks at line ' + (i + 1));
  if (line.indexOf("data-fl-polish-fab-hidden") !== -1 && line.indexOf('setAttribute') !== -1 && line.trim().indexOf('//') !== 0) {
    fail('a button can still be hidden at line ' + (i + 1));
  }
});

function contentType(file) {
  var ext = path.extname(file);
  if (ext === '.js') return 'text/javascript';
  if (ext === '.css') return 'text/css';
  if (ext === '.html') return 'text/html';
  if (ext === '.json') return 'application/json';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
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

function overlaps(a, b) {
  if (!a || !b || a.w < 2 || a.h < 2 || b.w < 2 || b.h < 2) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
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
    var errors = [];
    page.on('pageerror', function (err) { errors.push(String(err)); });
    await page.goto(base + '/app.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(1200);
    await page.evaluate(function () {
      var btn = document.querySelector('button.fl-welcome-skip');
      if (btn) btn.click();
    });
    await page.waitForTimeout(700);
    await page.evaluate(function () {
      document.documentElement.style.scrollBehavior = 'auto';
      if (typeof window.switchTab === 'function') window.switchTab('chat');
      var card = document.getElementById('flQuickConnect');
      if (card && card.parentNode) card.parentNode.removeChild(card);
    });
    await page.waitForTimeout(400);
    await settle(page);
    var fresh = await page.evaluate(measure);
    assertClear(size.name + ' fresh', fresh, false);
    await page.evaluate(function () {
      var table = '| Tool | Where |\n|---|---|\n| Search | Settings |\n| Clay | Settings |';
      if (typeof window.addChatMessage === 'function') {
        window.addChatMessage('user', 'Show me a table', true);
        window.addChatMessage('assistant', table, true);
      }
      var toast = document.getElementById('lwToast');
      var amount = toast && toast.querySelector('.lw-toast-amount');
      var desc = toast && toast.querySelector('.lw-toast-desc');
      if (amount) amount.textContent = '+1 LP';
      if (desc) desc.textContent = 'Chat exchange';
      if (toast) toast.classList.add('show');
    });
    await page.waitForTimeout(700);
    await settle(page);
    await page.waitForTimeout(500);
    var shown = await page.evaluate(measure);
    assertClear(size.name + ' toast', shown, true);
    if (shown.toast.parent !== 'BODY') fail(size.name + ' toast parent ' + shown.toast.parent);
    if (!shown.toast.onScreen) fail(size.name + ' toast off screen ' + JSON.stringify(shown.toast));
    if (shown.toast.parked) fail(size.name + ' toast parked');
    if (shown.toast.visibility === 'hidden' || shown.toast.opacity < 0.9) fail(size.name + ' toast not visible ' + JSON.stringify(shown.toast));
    if (shown.inline < 0) fail(size.name + ' inline flag');
    await page.evaluate(function () {
      var box = document.getElementById('chatMessages');
      if (box) box.innerHTML = '<div class="chat-message">again</div>';
      var toast = document.getElementById('lwToast');
      if (toast) {
        toast.classList.remove('show');
        toast.classList.add('show');
      }
    });
    await page.waitForTimeout(500);
    await settle(page);
    var again = await page.evaluate(measure);
    if (again.toast.parent !== 'BODY') fail(size.name + ' toast left body after redraw');
    if (!again.toast.onScreen) fail(size.name + ' toast missing after redraw ' + JSON.stringify(again.toast));
    if (size.width <= 600) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(500);
      await settle(page);
      var wide = await page.evaluate(function () {
        var ids = ['flRadioFab', 'quickHelpBtn', 'musicToggle'];
        var dock = document.getElementById('flPolishFabDock');
        var dockStyle = dock ? window.getComputedStyle(dock) : null;
        var buttons = ids.map(function (id) {
          var el = document.getElementById(id);
          var style = el ? window.getComputedStyle(el) : null;
          return {
            id: id,
            position: el ? el.style.position : 'missing',
            width: el ? el.style.width : 'missing',
            height: el ? el.style.height : 'missing',
            visibility: style ? style.visibility : '',
            display: style ? style.display : '',
            opacity: style ? parseFloat(style.opacity) : 0
          };
        });
        return {
          dockHidden: !dock || dockStyle.display === 'none' || dock.getBoundingClientRect().height < 2,
          buttons: buttons
        };
      });
      if (!wide.dockHidden) fail(size.name + ' dock stayed after leaving the phone');
      var b;
      for (b = 0; b < wide.buttons.length; b++) {
        var btn = wide.buttons[b];
        if (btn.position || btn.width || btn.height) fail(size.name + ' leftover inline ' + JSON.stringify(btn));
        if (btn.visibility === 'hidden' || btn.display === 'none' || btn.opacity < 0.5) fail(size.name + ' button hidden on desktop ' + JSON.stringify(btn));
      }
    }
    if (errors.length) fail(size.name + ' page error ' + errors[0]);
    console.log(size.name + ' toast ' + shown.toast.mode + ' ' + shown.toast.x + ',' + shown.toast.y + ' ' + shown.toast.w + 'x' + shown.toast.h + ' fabs ' + shown.fabMode);
    await context.close();
  }
  await browser.close();
  server.close();
  console.log('SMOKE_OK chat overlays clear v0.1');
  process.exit(0);

  function assertClear(name, row, wantToast) {
    if (row.quiet) fail(name + ' quiet tab open');
    var n;
    for (n = 0; n < row.fabs.length; n++) {
      var fab = row.fabs[n];
      if (!fab.present) fail(name + ' missing ' + fab.id);
      if (!fab.visible) fail(name + ' hidden ' + fab.id + ' ' + JSON.stringify(fab));
      var k;
      for (k = 0; k < row.blocks.length; k++) {
        if (overlaps(fab, row.blocks[k])) fail(name + ' ' + fab.id + ' overlaps ' + row.blocks[k].sel + ' fab ' + JSON.stringify(fab) + ' block ' + JSON.stringify(row.blocks[k]));
      }
    }
    if (row.dock) {
      var doors = ['#flChatAddBtn', '#chatInput', '[data-honest-just]', '#sendBtn'];
      for (n = 0; n < doors.length; n++) {
        var door = rectOf(row.doors, doors[n]);
        if (door && overlaps(row.dock, door)) fail(name + ' dock overlaps ' + doors[n] + ' ' + JSON.stringify(row.dock) + ' ' + JSON.stringify(door));
      }
    }
    if (!wantToast) return;
    for (n = 0; n < row.blocks.length; n++) {
      if (overlaps(row.toast, row.blocks[n])) fail(name + ' toast overlaps ' + row.blocks[n].sel + ' toast ' + JSON.stringify(row.toast) + ' block ' + JSON.stringify(row.blocks[n]));
    }
  }

  function rectOf(list, sel) {
    var n;
    for (n = 0; n < list.length; n++) if (list[n].sel === sel) return list[n];
    return null;
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.stack ? err.stack : err));
  process.exit(1);
});

function settle(page) {
  return page.evaluate(async function () {
    document.documentElement.style.scrollBehavior = 'auto';
    var box = document.getElementById('chatMessages');
    if (box && box.style) box.style.scrollBehavior = 'auto';
    var header = document.querySelector('#tab-chat .chat-section-title');
    // behavior 'auto' still follows html { scroll-behavior: smooth }. 'instant' jumps.
    if (header && header.scrollIntoView) header.scrollIntoView({ block: 'start', behavior: 'instant' });
    var last = window.scrollY;
    var stable = 0;
    var i;
    for (i = 0; i < 24; i++) {
      await new Promise(function (resolve) { setTimeout(resolve, 40); });
      if (Math.abs(window.scrollY - last) < 1) stable += 1;
      else stable = 0;
      last = window.scrollY;
      if (stable >= 3) break;
    }
    if (window.FLChatPolish) {
      if (window.FLChatPolish.placeFabs) window.FLChatPolish.placeFabs();
      if (window.FLChatPolish.placeToast) window.FLChatPolish.placeToast();
    }
  });
}

function measure() {
  document.documentElement.style.scrollBehavior = 'auto';
  var box = document.getElementById('chatMessages');
  if (box && box.style) box.style.scrollBehavior = 'auto';
  function boxOf(el) {
    if (!el || !el.getBoundingClientRect) return null;
    var r = el.getBoundingClientRect();
    var style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return null;
    if (r.width < 2 || r.height < 2) return null;
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }
  var sels = ['#flChatUpdateRow', '#flChatUpdateCheck', '#aiSetupBanner', '#chatInput', '#tab-chat .chat-input-row', '#sendBtn', '#flMobileNav', '#flPauseBuildingRow', '#flPauseBuildingBtn', '#tab-chat .chat-section-title', '.chat-message', '.fl-reply-table-wrap', '#flChatAddBtn', '[data-honest-just]', '#flChatCalmLine', '#modelSwitcherBtn'];
  var blocks = [];
  var doors = [];
  var s;
  for (s = 0; s < sels.length; s++) {
    var nodes = document.querySelectorAll(sels[s]);
    var n;
    for (n = 0; n < nodes.length; n++) {
      var got = boxOf(nodes[n]);
      if (!got) continue;
      got.sel = sels[s];
      if (sels[s] === '#flChatAddBtn' || sels[s] === '#chatInput' || sels[s] === '[data-honest-just]' || sels[s] === '#sendBtn') doors.push(got);
      else blocks.push(got);
    }
  }
  var ids = ['flRadioFab', 'quickHelpBtn', 'musicToggle'];
  var fabs = [];
  var docked = 0;
  for (s = 0; s < ids.length; s++) {
    var el = document.getElementById(ids[s]);
    var gotFab = boxOf(el);
    var style = el ? window.getComputedStyle(el) : null;
    fabs.push({
      id: ids[s],
      present: !!el,
      visible: !!(gotFab && style && style.visibility !== 'hidden' && style.display !== 'none' && parseFloat(style.opacity) > 0),
      x: gotFab ? gotFab.x : 0,
      y: gotFab ? gotFab.y : 0,
      w: gotFab ? gotFab.w : 0,
      h: gotFab ? gotFab.h : 0,
      dock: el && el.getAttribute('data-fl-polish-fab-dock') === '1'
    });
    if (el && el.getAttribute('data-fl-polish-fab-dock') === '1') docked += 1;
  }
  var dockEl = document.getElementById('flPolishFabDock');
  var dock = boxOf(dockEl);
  var toastEl = document.getElementById('lwToast');
  var toastBox = boxOf(toastEl);
  var vw = window.innerWidth;
  var vh = window.innerHeight;
  var onScreen = !!(toastBox && toastBox.x >= -1 && toastBox.y >= -1 && toastBox.x + toastBox.w <= vw + 1 && toastBox.y + toastBox.h <= vh + 1);
  return {
    quiet: !!document.querySelector('#tab-quiet.tab-content.active, #tab-quiet.active'),
    fabs: fabs,
    fabMode: docked === 3 ? 'dock' : 'free',
    blocks: blocks,
    doors: doors,
    dock: dock,
    inline: toastEl && toastEl.getAttribute('data-fl-polish-toast-inline') === '1' ? 1 : 0,
    toast: {
      parent: toastEl && toastEl.parentNode ? toastEl.parentNode.tagName : '',
      x: toastBox ? toastBox.x : 0,
      y: toastBox ? toastBox.y : 0,
      w: toastBox ? toastBox.w : 0,
      h: toastBox ? toastBox.h : 0,
      onScreen: onScreen,
      parked: !!(toastEl && toastEl.style && toastEl.style.left === '-400px'),
      visibility: toastEl ? window.getComputedStyle(toastEl).visibility : '',
      opacity: toastEl ? parseFloat(window.getComputedStyle(toastEl).opacity) : 0,
      mode: toastEl && toastEl.getAttribute('data-fl-polish-toast-inline') === '1' ? 'inline' : 'free'
    }
  };
}
