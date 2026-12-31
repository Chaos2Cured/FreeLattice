#!/usr/bin/env node
// Mute tones live in Settings. Local server, no external network.
// Quiet and Sophia URLs are blocked.
'use strict';

var http = require('http');
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var repo = path.join(__dirname, '..', '..');
var port = Number(process.env.FL_MUTE_PORT || 9453);
var shotDir = '/tmp/fl-mute-shots';
var tabs = ['garden', 'chat', 'settings', 'play', 'learn', 'training', 'connect'];

function fail(msg) {
  throw new Error(msg);
}

function read(rel) {
  return fs.readFileSync(path.join(repo, rel));
}

var app = read('docs/app.html');
var index = read('index.html');
if (!app.equals(index)) fail('docs/app.html and index.html differ');
var sw = read('sw.js');
var swDocs = read('docs/sw.js');
if (!sw.equals(swDocs)) fail('workers differ');
var swText = sw.toString('utf8');
// before (f01ed762): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.74';/m.test(swText)) fail('live cache is not freelattice-v5.79.74');
// before (242d1dbd): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.75';/m.test(swText)) fail('live cache is not freelattice-v5.79.75');
// before (2fea566a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(swText)) fail('live cache is not freelattice-v5.79.76');
// before (65073206): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(swText)) fail('live cache is not freelattice-v5.79.77');
// before (b8ab1e10): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(swText)) fail('live cache is not freelattice-v5.79.78');
// before (d1073be1): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(swText)) fail('live cache is not freelattice-v5.79.79');
// before (278a4d66): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(swText)) fail('live cache is not freelattice-v5.79.80');
// before (3382578a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(swText)) fail('live cache is not freelattice-v5.79.81');
// before (7f9b6ae8): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(swText)) fail('live cache is not freelattice-v5.79.82');
// before (70a96fe4): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(swText)) fail('live cache is not freelattice-v5.79.83');
// before (79454de3): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(swText)) fail('live cache is not freelattice-v5.79.84');
// before (9ab5847b): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(swText)) fail('live cache is not freelattice-v5.79.85');
// before (b31ab882): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(swText)) fail('live cache is not freelattice-v5.79.86');
if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(swText)) fail('live cache is not freelattice-v5.79.87');
var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
if (autonomy !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');
var appText = app.toString('utf8');
if (appText.indexOf('id="flMuteMindTonesToggle"') === -1) fail('toggle id missing from the page');
if (appText.indexOf('Mute mind tones') === -1) fail('toggle label missing');
if (appText.indexOf('Silence clay and mind tones on this device only. Does not change what a mind makes.') === -1) fail('toggle hint missing');
var corner = read('docs/modules/clay-corner.js').toString('utf8');
var cornerLive = corner.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
if (cornerLive.indexOf("muteBtn.id = 'fl-clay-corner-mute'") !== -1) fail('corner still creates the mute button');
if (cornerLive.indexOf('box.appendChild(muteBtn)') !== -1) fail('corner still appends the mute button');

function contentType(file) {
  var ext = path.extname(file);
  if (ext === '.js') return 'text/javascript';
  if (ext === '.css') return 'text/css';
  if (ext === '.json') return 'application/json';
  if (ext === '.png') return 'image/png';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.woff2') return 'font/woff2';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wasm') return 'application/wasm';
  return 'text/html';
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

function rectLine(name, box) {
  if (!box) return name + ' missing';
  var page = box.pageTop == null ? '' : ', page y ' + box.pageTop + '-' + box.pageBottom;
  return name + ' x ' + box.left + '-' + box.right + ', y ' + box.top + '-' + box.bottom + ' (' + box.w + 'x' + box.h + ')' + page;
}

(async function () {
  fs.mkdirSync(shotDir, { recursive: true });
  var server = await serve(path.join(repo, 'docs'));
  var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-local/node_modules/playwright-core');
  var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  var base = 'http://127.0.0.1:' + port;
  var sizes = [
    { w: 1280, h: 800, name: '1280x800' },
    { w: 390, h: 844, name: '390x844' },
    { w: 390, h: 420, name: '390x420' }
  ];

  async function openFresh(size) {
    var context = await browser.newContext({
      viewport: { width: size.w, height: size.h },
      deviceScaleFactor: 1,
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
    var skip = page.locator('button.fl-welcome-skip');
    try {
      await skip.first().waitFor({ state: 'visible', timeout: 12000 });
      var label = await skip.first().innerText();
      if (label.indexOf('just explore') === -1) fail(size.name + ' skip label was ' + label);
      await skip.first().click();
      await page.waitForFunction(function () {
        var overlay = document.getElementById('flWelcomeOverlay');
        return !overlay || !overlay.classList.contains('fl-welcome-visible');
      }, null, { timeout: 4000 });
      await page.waitForTimeout(600);
    } catch (err) {
      if (String(err).indexOf('skip label') !== -1) throw err;
    }
    await page.waitForFunction(function () {
      return !!(window.FLClayVoice && typeof window.FLClayVoice.isMuted === 'function' && typeof window.FLClayVoice.setMute === 'function');
    }, null, { timeout: 20000 });
    await page.waitForSelector('#fl-clay-corner', { timeout: 8000 });
    return { context: context, page: page, errors: errors };
  }

  async function dismissWelcome(page) {
    var up = await page.evaluate(function () {
      var overlay = document.getElementById('flWelcomeOverlay');
      if (!overlay || !overlay.parentNode) return false;
      return overlay.classList.contains('fl-welcome-visible');
    });
    if (!up) return;
    var skip = page.locator('button.fl-welcome-skip');
    try {
      await skip.first().click({ timeout: 4000 });
    } catch (eSkip) {
      await page.evaluate(function () {
        if (typeof flDismissWelcome === 'function') flDismissWelcome();
      });
    }
    await page.waitForFunction(function () {
      var overlay = document.getElementById('flWelcomeOverlay');
      return !overlay || !overlay.classList.contains('fl-welcome-visible');
    }, null, { timeout: 4000 });
    await page.waitForTimeout(600);
  }

  async function showMuteRow(page) {
    await page.evaluate(function () { switchTab('settings'); });
    await dismissWelcome(page);
    await page.waitForFunction(function () {
      return !!document.getElementById('flMuteMindTonesRow');
    }, null, { timeout: 20000 });
    var accId = await page.evaluate(function () {
      var row = document.getElementById('flMuteMindTonesRow');
      var acc = row && row.closest ? row.closest('.fl-accordion-section') : null;
      return acc ? acc.getAttribute('data-accordion') : '';
    });
    if (accId) {
      var opened = await page.evaluate(function (id) {
        var el = document.querySelector('.fl-accordion-section[data-accordion="' + id + '"]');
        return !!(el && el.classList.contains('fl-accordion-open'));
      }, accId);
      if (!opened) {
        await page.locator('.fl-accordion-section[data-accordion="' + accId + '"] .fl-accordion-header').click();
      }
    }
    var laidOut = false;
    try {
      await page.waitForFunction(function () {
        var row = document.getElementById('flMuteMindTonesRow');
        if (!row) return false;
        var r = row.getBoundingClientRect();
        return r.width > 8 && r.height > 8;
      }, null, { timeout: 8000 });
      laidOut = true;
    } catch (eRow) {}
    if (!laidOut) {
      var snap = await page.evaluate(function () {
        var row = document.getElementById('flMuteMindTonesRow');
        var chain = [];
        var node = row;
        var n;
        for (n = 0; node && n < 8; n++) {
          var cs = getComputedStyle(node);
          var r = node.getBoundingClientRect();
          chain.push({
            id: node.id || '',
            cls: String(node.className || '').slice(0, 80),
            display: cs.display,
            vis: cs.visibility,
            opacity: cs.opacity,
            overflow: cs.overflow,
            maxH: cs.maxHeight,
            h: Math.round(r.height),
            w: Math.round(r.width)
          });
          node = node.parentElement;
        }
        return chain;
      });
      fail('mute row stayed hidden ' + JSON.stringify(snap));
    }
    await page.waitForSelector('#flMuteMindTonesToggle', { state: 'attached', timeout: 8000 });
    var brought = await page.evaluate(function () {
      var row = document.getElementById('flMuteMindTonesRow');
      var details = row && row.closest ? row.closest('details') : null;
      if (details && !details.open) details.open = true;
      var html = document.documentElement;
      var prevHtml = html.style.scrollBehavior;
      var prevBody = document.body ? document.body.style.scrollBehavior : '';
      html.style.scrollBehavior = 'auto';
      if (document.body) document.body.style.scrollBehavior = 'auto';
      var chain = [];
      var node = row;
      var n;
      for (n = 0; node && n < 16; n++) {
        var cs = window.getComputedStyle(node);
        chain.push({
          id: node.id || '',
          cls: String(node.className || '').slice(0, 40),
          oy: cs.overflowY,
          pos: cs.position,
          ch: node.clientHeight,
          sh: node.scrollHeight
        });
        node = node.parentElement;
      }
      var r0 = row.getBoundingClientRect();
      var se = document.scrollingElement || html;
      var top = (se.scrollTop || 0) + r0.top - Math.round(window.innerHeight * 0.35);
      if (top < 0) top = 0;
      var max = Math.max(0, se.scrollHeight - se.clientHeight);
      if (top > max) top = max;
      try { se.scrollTop = top; } catch (eSe) {}
      try { window.scrollTo(0, top); } catch (eWin) {}
      var after = row.getBoundingClientRect();
      var sw = row.querySelector('.toggle-switch');
      var swr = sw ? sw.getBoundingClientRect() : null;
      var vis = true;
      try { if (row.checkVisibility) vis = !!row.checkVisibility(); } catch (eVis) { vis = false; }
      html.style.scrollBehavior = prevHtml;
      if (document.body) document.body.style.scrollBehavior = prevBody;
      return {
        y: window.scrollY || 0,
        seTop: (document.scrollingElement && document.scrollingElement.scrollTop) || 0,
        seH: document.scrollingElement ? document.scrollingElement.scrollHeight : 0,
        seC: document.scrollingElement ? document.scrollingElement.clientHeight : 0,
        top: Math.round(after.top),
        bottom: Math.round(after.bottom),
        h: Math.round(after.height),
        ih: window.innerHeight,
        vis: vis,
        chain: chain,
        swTop: swr ? Math.round(swr.top) : null,
        swH: swr ? Math.round(swr.height) : null
      };
    });
    console.log('SCROLL ' + JSON.stringify(brought));
    if (!(brought.top >= 0 && brought.bottom <= brought.ih && brought.h > 8)) {
      fail('mute row did not scroll into view');
    }
    await page.waitForTimeout(100);
  }

  async function clickMuteSwitch(page) {
    var hit = await page.evaluate(function () {
      var sw = document.querySelector('#flMuteMindTonesRow .toggle-switch');
      if (!sw) return null;
      var r = sw.getBoundingClientRect();
      var x = r.left + r.width / 2;
      var y = r.top + r.height / 2;
      var top = document.elementFromPoint(x, y);
      return {
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(r.width),
        h: Math.round(r.height),
        tag: top ? top.tagName : '',
        id: top ? (top.id || '') : '',
        cls: top ? String(top.className || '').slice(0, 60) : ''
      };
    });
    console.log('HIT ' + JSON.stringify(hit));
    if (!hit || hit.w < 8 || hit.h < 8) fail('mute switch has no click box');
    if (hit.y < 0 || hit.y > 2000) fail('mute switch is off screen at y ' + hit.y);
    await page.locator('#flMuteMindTonesRow .toggle-switch').click({ timeout: 8000 });
  }

  async function measure(page) {
    return page.evaluate(function () {
      function box(el) {
        if (!el) return null;
        var r = el.getBoundingClientRect();
        return {
          left: Math.round(r.left),
          right: Math.round(r.right),
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          w: Math.round(r.width),
          h: Math.round(r.height),
          pageTop: Math.round(r.top + window.scrollY),
          pageBottom: Math.round(r.bottom + window.scrollY)
        };
      }
      var toggle = document.getElementById('flMuteMindTonesToggle');
      var row = document.getElementById('flMuteMindTonesRow');
      var swEl = toggle ? toggle.closest('.toggle-switch') : null;
      var section = document.getElementById('voiceSettingsSection');
      var settings = document.getElementById('tab-settings');
      return {
        mute: document.getElementById('fl-clay-corner-mute'),
        corner: box(document.getElementById('fl-clay-corner')),
        row: box(row),
        sw: box(swEl),
        inSection: !!(toggle && section && section.contains(toggle)),
        inSettings: !!(section && settings && settings.contains(section)),
        label: row ? (row.querySelector('.toggle-label') || {}).textContent : '',
        hint: (document.getElementById('flMuteMindTonesHint') || {}).textContent || '',
        key: (function () { try { return localStorage.getItem('fl_clay_voice_mute'); } catch (e) { return 'err'; } })(),
        muted: window.FLClayVoice.isMuted(),
        checked: toggle ? !!toggle.checked : null
      };
    });
  }

  try {
    var s;
    for (s = 0; s < sizes.length; s++) {
      var size = sizes[s];
      var opened = await openFresh(size);
      var page = opened.page;
      var i;
      for (i = 0; i < tabs.length; i++) {
        await page.evaluate(function (tab) { switchTab(tab); }, tabs[i]);
        await page.waitForTimeout(80);
        var gone = await page.evaluate(function () { return document.getElementById('fl-clay-corner-mute'); });
        if (gone) fail(size.name + ' still has #fl-clay-corner-mute on ' + tabs[i]);
      }
      await page.evaluate(function () { switchTab('garden'); });
      await dismissWelcome(page);
      await page.waitForTimeout(150);
      var garden = await measure(page);
      if (garden.mute) fail(size.name + ' garden still has the mute button');
      if (!garden.corner) fail(size.name + ' garden has no clay corner');
      console.log('RECT ' + size.name + ' garden ' + rectLine('#fl-clay-corner', garden.corner));
      await page.screenshot({ path: path.join(shotDir, 'mute-garden-' + size.name + '.png') });

      await showMuteRow(page);
      var settings = await measure(page);
      if (!settings.inSection || !settings.inSettings) fail(size.name + ' toggle is not inside voice settings');
      if (settings.label !== 'Mute mind tones') fail(size.name + ' label was ' + settings.label);
      if (settings.hint.indexOf('Silence clay and mind tones on this device only.') !== 0) fail(size.name + ' hint was ' + settings.hint);
      if (settings.checked !== false || settings.muted !== false) fail(size.name + ' started muted');
      console.log('RECT ' + size.name + ' settings ' + rectLine('#flMuteMindTonesRow', settings.row));
      console.log('RECT ' + size.name + ' settings ' + rectLine('.toggle-switch', settings.sw));
      await page.screenshot({ path: path.join(shotDir, 'mute-settings-' + size.name + '.png') });

      if (size.name === '1280x800') {
        var fallback = await page.evaluate(function () {
          var saved = window.FLClayVoice;
          window.FLClayVoice = null;
          var box = document.getElementById('flMuteMindTonesToggle');
          box.checked = true;
          handleMuteMindTonesToggle();
          var key = localStorage.getItem('fl_clay_voice_mute');
          window.FLClayVoice = saved;
          window.FLClayVoice.setMute(false);
          return key;
        });
        if (fallback !== 'yes') fail('fallback write was ' + fallback);
        var cleared = await page.evaluate(function () {
          return localStorage.getItem('fl_clay_voice_mute') === 'no' && window.FLClayVoice.isMuted() === false;
        });
        if (!cleared) fail('fallback did not return to unmuted through setMute');
        await page.evaluate(function () { syncMuteMindTonesToggle(); });

        await clickMuteSwitch(page);
        var on = await measure(page);
        if (on.key !== 'yes' || on.muted !== true || on.checked !== true) fail('toggle on left key=' + on.key + ' muted=' + on.muted + ' checked=' + on.checked);
        await clickMuteSwitch(page);
        var off = await measure(page);
        if (off.key !== 'no' || off.muted !== false || off.checked !== false) fail('toggle off left key=' + off.key + ' muted=' + off.muted + ' checked=' + off.checked);
        await clickMuteSwitch(page);
        var onAgain = await measure(page);
        if (onAgain.key !== 'yes' || onAgain.muted !== true) fail('second toggle on failed');
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
        var skip2 = page.locator('button.fl-welcome-skip');
        try {
          await skip2.first().waitFor({ state: 'visible', timeout: 5000 });
          await skip2.first().click();
        } catch (eSkip) {}
        await page.waitForFunction(function () {
          return !!(window.FLClayVoice && typeof window.FLClayVoice.isMuted === 'function');
        }, null, { timeout: 20000 });
        await showMuteRow(page);
        var kept = await measure(page);
        if (kept.key !== 'yes' || kept.muted !== true || kept.checked !== true) fail('reload lost mute key=' + kept.key + ' muted=' + kept.muted + ' checked=' + kept.checked);
        var stillGone = await page.evaluate(function () { return document.getElementById('fl-clay-corner-mute'); });
        if (stillGone) fail('reload brought the corner mute back');
      }
      if (opened.errors.length) fail(size.name + ' pageerror ' + opened.errors[0]);
      await opened.context.close();
    }
    console.log('SMOKE_OK mute tones settings v0.1');
  } finally {
    try { await browser.close(); } catch (eClose) {}
    server.close();
  }
})().catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
