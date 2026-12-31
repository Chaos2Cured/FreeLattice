#!/usr/bin/env node
// Search, Clay, and per-chat learning live in Settings. Local server. No external network.
// Quiet and Sophia URLs are blocked. Shots stay in /tmp.
'use strict';

var fs = require('fs');
var path = require('path');
var http = require('http');
var crypto = require('crypto');

var repo = path.join(__dirname, '..', '..');
var port = Number(process.env.FL_CHAT_CONTROLS_PORT || 9461);
var shotDir = process.env.FL_SHOT_DIR || '/tmp/fl-chat-controls-shots';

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
var sw = read('sw.js');
var swDocs = read('docs/sw.js');
if (!sw.equals(swDocs)) fail('workers differ');
// before (242d1dbd): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.75';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.75');
// before (2fea566a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.76');
// before (65073206): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.77');
// before (b8ab1e10): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.78');
// before (d1073be1): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.79');
// before (278a4d66): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.80');
// before (3382578a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.81');
// before (7f9b6ae8): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.82');
// before (70a96fe4): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.83');
// before (79454de3): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.84');
// before (9ab5847b): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.85');
// before (b31ab882): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.86');
if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(sw.toString('utf8'))) fail('live cache is not freelattice-v5.79.87');
var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
if (autonomy !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');
var chatAutonomy = crypto.createHash('md5').update(read('docs/modules/chat-autonomy.js')).digest('hex');
if (chatAutonomy !== '184bd9cc5eb2eb8d2b08d7841364fd8b') fail('chat-autonomy.js changed');
var appText = app.toString('utf8');
if (appText.indexOf('id="flSettingsChatControls"') === -1) fail('settings home missing');
if (appText.indexOf('id="flSettingsSearchSlot"') === -1) fail('search slot missing');
if (appText.indexOf('id="flSettingsClaySlot"') === -1) fail('clay slot missing');
if (appText.indexOf('id="flSettingsLearnSlot"') === -1) fail('learn slot missing');
if (appText.indexOf('src="modules/chat-controls-settings.js"') === -1) fail('module script missing');
if (appText.indexOf('id="flLearnChatSwitch"') === -1) fail('learn switch id missing');
var clay = read('docs/modules/particle-clay.js').toString('utf8');
if (clay.indexOf("heldToggle.closest('#flSettingsChatControls')") === -1) fail('clay pull-back guard missing');
if (clay.indexOf('function flipClay') === -1) fail('flipClay missing');
var mod = read('docs/modules/chat-controls-settings.js').toString('utf8');
if (mod.indexOf('Learning from this chat: on') === -1) fail('learn on words missing');
if (mod.indexOf('Learning from this chat: off') === -1) fail('learn off words missing');
if (mod.indexOf('Chat choices') === -1) fail('chat choices missing');
if (mod.indexOf('data-fl-clay-state') === -1) fail('clay state missing');
if (mod.indexOf('\\u00b7 on') === -1 && mod.indexOf('\u00b7 on') === -1) fail('clay mark missing');
if (mod.indexOf('localStorage.setItem') !== -1) fail('module writes storage');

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

function boxOf(rect) {
  if (!rect) return null;
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    w: Math.round(rect.w),
    h: Math.round(rect.h)
  };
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
  var report = [];

  async function openFresh(size) {
    var context = await browser.newContext({
      viewport: { width: size.w, height: size.h },
      deviceScaleFactor: 1,
      serviceWorkers: 'block'
    });
    await context.route('**/*', function (route) {
      var url = route.request().url();
      if (blockedPath(url)) return route.abort();
      if (url.indexOf(':11434') !== -1) return route.abort();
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
      await page.waitForTimeout(700);
    } catch (err) {
      if (String(err).indexOf('skip label') !== -1) throw err;
    }
    await page.waitForFunction(function () {
      return document.getElementById('flChatSearchToggle') && document.getElementById('fl-clay-toggle') && document.getElementById('flSettingsChatControls');
    }, null, { timeout: 20000 });
    await page.evaluate(function () { if (typeof window.switchTab === 'function') window.switchTab('chat'); });
    await page.waitForTimeout(500);
    return { context: context, page: page, errors: errors };
  }

  async function dismissWelcome(page) {
    var up = await page.evaluate(function () {
      var overlay = document.getElementById('flWelcomeOverlay');
      return !!(overlay && overlay.classList.contains('fl-welcome-visible'));
    });
    if (!up) return;
    try { await page.locator('button.fl-welcome-skip').first().click({ timeout: 4000 }); } catch (eSkip) {}
    await page.waitForTimeout(600);
  }

  async function measure(page) {
    return page.evaluate(function () {
      function rect(id) {
        var el = document.getElementById(id);
        if (!el) return null;
        var r = el.getBoundingClientRect();
        var cs = getComputedStyle(el);
        return {
          x: r.x, y: r.y, w: r.width, h: r.height,
          text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
          shown: cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0 && r.width > 0 && r.height > 0,
          inChat: !!(el.closest && el.closest('#tab-chat')),
          inSettings: !!(el.closest && el.closest('#flSettingsChatControls'))
        };
      }
      var pill = document.getElementById('fl-clay-pill');
      var after = '';
      if (pill) after = getComputedStyle(pill, '::after').content || '';
      var band = document.getElementById('chatFeelMarketBand');
      var bandCs = band ? getComputedStyle(band) : null;
      var learnItem = document.getElementById('flChatAddLearn');
      var choices = document.getElementById('flChatAddChoices');
      var menu = document.getElementById('flChatAddMenu');
      var ids = [];
      if (menu) {
        ids = Array.prototype.map.call(menu.querySelectorAll('.fl-add-item'), function (el) { return el.id; });
      }
      var nb = document.getElementById('fl-ws-open');
      var sp = document.getElementById('fl-ws-view-open');
      var settings = document.getElementById('flSettingsChatControls');
      return {
        search: rect('flChatSearchToggle'),
        clay: rect('fl-clay-toggle'),
        learn: rect('flLearnChatSwitch'),
        connect: rect('fl-connect-play-toggle'),
        feel: rect('chatPresenceToggle'),
        market: rect('chatMarketToggle'),
        pill: rect('fl-clay-pill'),
        clayState: pill ? pill.getAttribute('data-fl-clay-state') : '',
        clayTitle: pill ? pill.getAttribute('title') : '',
        clayLabel: pill ? pill.getAttribute('aria-label') : '',
        after: after,
        searchKey: localStorage.getItem('fl_searchEnabled'),
        clayKey: localStorage.getItem('fl_clay'),
        learnKey: localStorage.getItem('fl_learn_off_chats'),
        web: (function () {
          var el = document.getElementById('webSearchToggle');
          return el ? !!el.checked : null;
        })(),
        band: band ? {
          x: band.getBoundingClientRect().x,
          y: band.getBoundingClientRect().y,
          w: band.getBoundingClientRect().width,
          h: band.getBoundingClientRect().height,
          maxHeight: bandCs.maxHeight,
          overflowY: bandCs.overflowY,
          scrollHeight: band.scrollHeight,
          clientHeight: band.clientHeight
        } : null,
        learnItem: learnItem ? {
          text: (learnItem.textContent || '').replace(/\s+/g, ' ').trim(),
          disabled: learnItem.getAttribute('aria-disabled'),
          pressed: learnItem.getAttribute('aria-pressed')
        } : null,
        choicesText: choices ? (choices.textContent || '').replace(/\s+/g, ' ').trim() : '',
        menuIds: ids,
        notebookInSettings: !!(nb && settings && settings.contains(nb)),
        spiralInSettings: !!(sp && settings && settings.contains(sp)),
        notebookInPanel: !!(nb && nb.closest && nb.closest('#fl-clay-pill-panel')),
        spiralInPanel: !!(sp && sp.closest && sp.closest('#fl-clay-pill-panel')),
        fab: rect('flRadioFab'),
        help: rect('quickHelpBtn'),
        music: rect('musicToggle')
      };
    });
  }

  async function openSettings(page) {
    await page.evaluate(function () {
      if (typeof window.switchTab === 'function') window.switchTab('settings');
      var adv = document.querySelector('#tab-settings details.fl-zone-advanced');
      if (adv) adv.open = true;
      var node = document.getElementById('flSettingsChatControls');
      while (node) {
        if (node.tagName === 'DETAILS') node.open = true;
        node = node.parentElement;
      }
      var acc = document.querySelector('.fl-accordion-section[data-accordion="display-prefs"]');
      if (acc && !acc.classList.contains('fl-accordion-open')) {
        var header = acc.querySelector('.fl-accordion-header');
        if (header) header.click();
      }
    });
    await page.waitForTimeout(400);
    await page.evaluate(function () {
      var box = document.getElementById('flSettingsChatControls');
      var html = document.documentElement;
      if (html && html.style) html.style.scrollBehavior = 'auto';
      if (box && box.scrollIntoView) {
        try { box.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch (eView) {}
      }
      var rect = box ? box.getBoundingClientRect() : null;
      var se = document.scrollingElement || html;
      if (rect && se) se.scrollTop = Math.max(0, (se.scrollTop || 0) + rect.top - 16);
    });
    await page.waitForTimeout(200);
  }

  var i;
  for (i = 0; i < sizes.length; i++) {
    var size = sizes[i];
    var opened = await openFresh(size);
    var page = opened.page;
    await dismissWelcome(page);
    var chat = await measure(page);
    if (!chat.search || chat.search.inChat || chat.search.shown) fail(size.name + ' search still in chat ' + JSON.stringify(chat.search));
    if (!chat.clay || chat.clay.inChat || chat.clay.shown) fail(size.name + ' clay toggle still in chat ' + JSON.stringify(chat.clay));
    if (!chat.learn || chat.learn.inChat || chat.learn.shown) fail(size.name + ' learn switch still in chat ' + JSON.stringify(chat.learn));
    if (!chat.connect || !chat.feel || !chat.market || !chat.pill) fail(size.name + ' chip missing');
    if (chat.clayState !== 'on') fail(size.name + ' clay state ' + chat.clayState);
    if (chat.after.indexOf('on') === -1) fail(size.name + ' clay mark ' + chat.after);
    if (chat.clayTitle !== 'Clay: let the mind shape light here') fail(size.name + ' clay title ' + chat.clayTitle);
    if (chat.clayLabel !== 'Clay: let the mind shape light here') fail(size.name + ' clay label ' + chat.clayLabel);
    if (chat.searchKey === 'false') fail(size.name + ' search default off');
    if (chat.clayKey === 'off') fail(size.name + ' clay default off');
    if (chat.notebookInSettings || chat.spiralInSettings) fail(size.name + ' notebook or spiral in settings');
    ['fab', 'help', 'music'].forEach(function (key) {
      if (!chat[key] || !chat[key].shown) fail(size.name + ' floating ' + key + ' ' + JSON.stringify(chat[key]));
    });
    await page.screenshot({ path: path.join(shotDir, 'keep-1-' + size.name + '-chat.png'), fullPage: true });
    console.log('RECT ' + size.name + ' chat search ' + JSON.stringify(boxOf(chat.search)));
    console.log('RECT ' + size.name + ' chat clay-toggle ' + JSON.stringify(boxOf(chat.clay)));
    console.log('RECT ' + size.name + ' chat learn ' + JSON.stringify(boxOf(chat.learn)));
    console.log('RECT ' + size.name + ' connect ' + JSON.stringify(boxOf(chat.connect)));
    console.log('RECT ' + size.name + ' feel ' + JSON.stringify(boxOf(chat.feel)));
    console.log('RECT ' + size.name + ' market ' + JSON.stringify(boxOf(chat.market)));
    console.log('RECT ' + size.name + ' clay-pill ' + JSON.stringify(boxOf(chat.pill)) + ' after ' + chat.after);
    console.log('RECT ' + size.name + ' band ' + JSON.stringify(chat.band));
    console.log('SHOT keep-1-' + size.name + '-chat.png');

    await page.click('#flChatAddBtn');
    await page.waitForTimeout(250);
    var menu = await measure(page);
    if (!menu.learnItem) fail(size.name + ' learn item missing');
    var swState = await page.evaluate(function () {
      var sw = document.querySelector('#flLearnChatSwitch button[role=switch]');
      return { disabled: !!(sw && sw.disabled), checked: sw ? sw.getAttribute('aria-checked') : '' };
    });
    if (swState.disabled) {
      if (menu.learnItem.disabled !== 'true') fail(size.name + ' learn item not dimmed ' + JSON.stringify(menu.learnItem));
      if (menu.learnItem.text.indexOf('after the first message') === -1) fail(size.name + ' learn item words ' + menu.learnItem.text);
    } else if (menu.learnItem.disabled === 'true') {
      fail(size.name + ' learn item dimmed while the switch is on ' + JSON.stringify(menu.learnItem));
    } else if (swState.checked === 'true') {
      if (menu.learnItem.text.indexOf('Learning from this chat: off') !== 0) fail(size.name + ' learn item off words ' + menu.learnItem.text);
    } else if (menu.learnItem.text.indexOf('Learning from this chat: on') !== 0) {
      fail(size.name + ' learn item on words ' + menu.learnItem.text);
    }
    console.log('LEARN ' + size.name + ' ' + JSON.stringify({ switch: swState, item: menu.learnItem }));
    if (menu.menuIds[menu.menuIds.length - 1] !== 'flChatAddChoices') fail(size.name + ' choices not last ' + menu.menuIds.join(','));
    var searchAt = menu.menuIds.indexOf('flChatAddSearch');
    var learnAt = menu.menuIds.indexOf('flChatAddLearn');
    var snowAt = menu.menuIds.indexOf('flSnowflakeAdd');
    if (learnAt !== searchAt + 1 && !(snowAt === searchAt + 1 && learnAt === snowAt + 1)) {
      fail(size.name + ' learn item seat ' + menu.menuIds.join(','));
    }
    if (size.name === '1280x800') {
      await page.screenshot({ path: path.join(shotDir, 'keep-1-' + size.name + '-add-menu.png') });
      console.log('SHOT keep-1-' + size.name + '-add-menu.png');
      var dimmed = await page.evaluate(async function () {
        function snap() {
          var sw = document.querySelector('#flLearnChatSwitch button[role=switch]');
          var word = document.querySelector('#flChatAddLearn .fl-add-word');
          return {
            disabled: !!(sw && sw.disabled),
            itemDisabled: (document.getElementById('flChatAddLearn') || {}).getAttribute ? document.getElementById('flChatAddLearn').getAttribute('aria-disabled') : '',
            text: word ? word.textContent : ''
          };
        }
        function frames() {
          return new Promise(function (resolve) {
            requestAnimationFrame(function () { requestAnimationFrame(resolve); });
          });
        }
        var saved = state.currentConversationId;
        state.currentConversationId = '';
        if (window.FLLearn && typeof FLLearn.chatSwitch === 'function') FLLearn.chatSwitch();
        await frames();
        var off = snap();
        state.currentConversationId = saved;
        if (window.FLLearn && typeof FLLearn.chatSwitch === 'function') FLLearn.chatSwitch();
        await frames();
        return { off: off, back: snap() };
      });
      if (!dimmed.off.disabled || dimmed.off.itemDisabled !== 'true' || dimmed.off.text.indexOf('after the first message') === -1) {
        fail('learn dim when no chat ' + JSON.stringify(dimmed));
      }
      if (dimmed.back.disabled || dimmed.back.text.indexOf('Learning from this chat: on') !== 0) {
        fail('learn restored ' + JSON.stringify(dimmed));
      }
      console.log('LEARN_DIM ' + JSON.stringify(dimmed));
    }
    await page.keyboard.press('Escape');
    await page.evaluate(function () {
      if (window.FLChatBottom && typeof window.FLChatBottom.close === 'function') window.FLChatBottom.close();
    });

    if (size.name === '1280x800') {
      await page.click('#flChatAddBtn');
      await page.waitForTimeout(200);
      await page.click('#flChatAddChoices');
      await page.waitForTimeout(700);
      var landed = await page.evaluate(function () {
        var adv = document.querySelector('#tab-settings details.fl-zone-advanced');
        var box = document.getElementById('flSettingsChatControls');
        var r = box ? box.getBoundingClientRect() : null;
        var active = document.querySelector('.tab-content.active, .tab-panel.active');
        return {
          advanced: !!(adv && adv.open),
          settings: document.getElementById('tab-settings') && document.getElementById('tab-settings').className,
          inView: !!(r && r.height > 20 && r.top < window.innerHeight && r.bottom > 0),
          top: r ? Math.round(r.top) : null
        };
      });
      if (!landed.advanced) fail('chat choices did not open advanced ' + JSON.stringify(landed));
      if (!landed.inView) fail('chat choices did not show controls ' + JSON.stringify(landed));
      console.log('CHOICES ' + JSON.stringify(landed));
    } else {
      await openSettings(page);
    }
    await dismissWelcome(page);
    var settings = await measure(page);
    if (!settings.search || !settings.search.inSettings || settings.search.h < 44) fail(size.name + ' search row ' + JSON.stringify(settings.search));
    if (!settings.clay || !settings.clay.inSettings || settings.clay.h < 44) fail(size.name + ' clay row ' + JSON.stringify(settings.clay));
    if (!settings.learn || !settings.learn.inSettings) fail(size.name + ' learn row ' + JSON.stringify(settings.learn));
    if (settings.search.text.indexOf('Search on') !== 0) fail(size.name + ' search label ' + settings.search.text);
    if (settings.clay.text.indexOf('Clay: On') !== 0) fail(size.name + ' clay label ' + settings.clay.text);
    await page.screenshot({ path: path.join(shotDir, 'keep-1-' + size.name + '-settings.png'), fullPage: true });
    console.log('RECT ' + size.name + ' settings search ' + JSON.stringify(boxOf(settings.search)) + ' ' + settings.search.text);
    console.log('RECT ' + size.name + ' settings clay ' + JSON.stringify(boxOf(settings.clay)) + ' ' + settings.clay.text);
    console.log('RECT ' + size.name + ' settings learn ' + JSON.stringify(boxOf(settings.learn)) + ' ' + settings.learn.text);
    console.log('SHOT keep-1-' + size.name + '-settings.png');
    if (opened.errors.length) fail(size.name + ' page error ' + opened.errors[0]);
    report.push({ size: size.name, chat: chat, settings: settings });
    await opened.context.close();
  }

  var behavior = await openFresh(sizes[0]);
  var page = behavior.page;
  await dismissWelcome(page);
  await openSettings(page);
  await page.click('#flChatSearchToggle');
  await page.waitForTimeout(200);
  var off = await page.evaluate(function () {
    var btn = document.getElementById('flChatSearchToggle');
    var web = document.getElementById('webSearchToggle');
    var add = document.querySelector('#flChatAddSearch .fl-add-word');
    return {
      text: btn ? btn.textContent : '',
      key: localStorage.getItem('fl_searchEnabled'),
      web: web ? web.checked : null,
      add: add ? add.textContent : ''
    };
  });
  if (off.text.indexOf('Search off') !== 0 || off.key !== 'false' || off.web !== false) fail('search off ' + JSON.stringify(off));
  await page.evaluate(function () {
    var web = document.getElementById('webSearchToggle');
    var node = web;
    while (node) {
      if (node.tagName === 'DETAILS') node.open = true;
      node = node.parentElement;
    }
    var acc = web && web.closest ? web.closest('.fl-accordion-section') : null;
    if (acc && !acc.classList.contains('fl-accordion-open')) {
      var header = acc.querySelector('.fl-accordion-header');
      if (header) header.click();
    }
    if (web && web.scrollIntoView) {
      try { web.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (eView) {}
    }
  });
  await page.waitForTimeout(300);
  await page.locator('#webSearchToggle').click({ force: false });
  await page.waitForTimeout(200);
  var onAgain = await page.evaluate(function () {
    var btn = document.getElementById('flChatSearchToggle');
    var web = document.getElementById('webSearchToggle');
    return {
      text: btn ? btn.textContent : '',
      key: localStorage.getItem('fl_searchEnabled'),
      web: web ? web.checked : null
    };
  });
  if (onAgain.text.indexOf('Search on') !== 0 || onAgain.web !== true) fail('search back ' + JSON.stringify(onAgain));

  await page.click('#fl-clay-toggle');
  await page.waitForTimeout(250);
  var clayOff = await page.evaluate(function () {
    var btn = document.getElementById('fl-clay-toggle');
    var pill = document.getElementById('fl-clay-pill');
    var after = pill ? getComputedStyle(pill, '::after').content : '';
    return {
      text: btn ? btn.textContent : '',
      key: localStorage.getItem('fl_clay'),
      parent: btn && btn.parentElement ? btn.parentElement.id : '',
      state: pill ? pill.getAttribute('data-fl-clay-state') : '',
      after: after,
      title: pill ? pill.getAttribute('title') : '',
      label: pill ? pill.getAttribute('aria-label') : ''
    };
  });
  if (clayOff.text.indexOf('Clay: Off') !== 0 || clayOff.key !== 'off') fail('clay off ' + JSON.stringify(clayOff));
  if (clayOff.parent !== 'flSettingsClaySlot') fail('clay left settings ' + clayOff.parent);
  if (clayOff.state !== 'off' || clayOff.after.indexOf('off') === -1) fail('clay mark off ' + JSON.stringify(clayOff));
  if (clayOff.title !== 'Clay: let the mind shape light here' || clayOff.label !== 'Clay: let the mind shape light here') fail('clay name changed ' + JSON.stringify(clayOff));

  await page.evaluate(function () { if (typeof window.switchTab === 'function') window.switchTab('chat'); });
  await page.waitForTimeout(200);
  await page.click('#fl-clay-pill');
  await page.waitForTimeout(200);
  await page.click('#fl-clay-pill');
  await page.waitForTimeout(200);
  var still = await page.evaluate(function () {
    var btn = document.getElementById('fl-clay-toggle');
    var pill = document.getElementById('fl-clay-pill');
    return {
      parent: btn && btn.parentElement ? btn.parentElement.id : '',
      state: pill ? pill.getAttribute('data-fl-clay-state') : '',
      after: pill ? getComputedStyle(pill, '::after').content : '',
      title: pill ? pill.getAttribute('title') : ''
    };
  });
  if (still.parent !== 'flSettingsClaySlot' || still.state !== 'off') fail('clay flicker ' + JSON.stringify(still));
  await openSettings(page);
  await page.click('#fl-clay-toggle');
  await page.waitForTimeout(200);

  var sent = await page.evaluate(async function () {
    state.isLocal = true;
    state.provider = 'browser';
    window.BrowserAI = window.BrowserAI || {};
    BrowserAI.ready = true;
    BrowserAI.chat = function () { return Promise.resolve('A short stand-in reply from this device.'); };
    var input = document.getElementById('chatInput');
    input.value = 'Hello from this walk.';
    if (typeof sendMessage === 'function') await sendMessage();
    return {
      id: state.currentConversationId || '',
      text: document.getElementById('chatMessages') ? document.getElementById('chatMessages').innerText.slice(0, 240) : ''
    };
  });
  console.log('STUB ' + JSON.stringify(sent));
  if (!sent.id) fail('stand-in did not create a chat');
  if (sent.text.indexOf('stand-in reply') === -1) fail('stand-in reply missing ' + sent.text);
  await page.waitForTimeout(400);
  var learned = await page.evaluate(function () {
    if (window.FLLearn && typeof FLLearn.chatSwitch === 'function') FLLearn.chatSwitch();
    var sw = document.querySelector('#flLearnChatSwitch button[role=switch]');
    return {
      disabled: !!(sw && sw.disabled),
      text: sw ? sw.textContent : '',
      checked: sw ? sw.getAttribute('aria-checked') : ''
    };
  });
  if (learned.disabled) fail('learn still disabled ' + JSON.stringify(learned));
  if (learned.text.indexOf("Don't learn") === -1 || learned.checked === 'true') fail('learn default ' + JSON.stringify(learned));
  await page.evaluate(function () { if (typeof window.switchTab === 'function') window.switchTab('chat'); });
  await page.waitForTimeout(200);
  var shifted = await page.evaluate(function () {
    var input = document.getElementById('chatInput');
    var before = input.value;
    var ev = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true });
    input.dispatchEvent(ev);
    return { value: input.value, grew: input.value.length > before.length || input.value.indexOf('\n') !== -1 };
  });
  console.log('SHIFT ' + JSON.stringify(shifted));
  await page.click('#flChatAddBtn');
  await page.waitForTimeout(200);
  await page.click('#flChatAddLearn');
  await page.waitForTimeout(250);
  var fromAdd = await page.evaluate(function () {
    var sw = document.querySelector('#flLearnChatSwitch button[role=switch]');
    var word = document.querySelector('#flChatAddLearn .fl-add-word');
    var small = document.querySelector('#flLearnChatSwitch small');
    return {
      checked: sw ? sw.getAttribute('aria-checked') : '',
      text: sw ? sw.textContent : '',
      help: small ? small.textContent : '',
      item: word ? word.textContent : '',
      key: localStorage.getItem('fl_learn_off_chats')
    };
  });
  if (fromAdd.checked !== 'true' || fromAdd.text.indexOf('☑') === -1) fail('learn from add ' + JSON.stringify(fromAdd));
  if (fromAdd.item.indexOf('Learning from this chat: off') !== 0) fail('learn add words ' + JSON.stringify(fromAdd));
  if (!fromAdd.key || fromAdd.key.indexOf(sent.id) === -1) fail('learn key from add ' + JSON.stringify(fromAdd));
  await openSettings(page);
  await page.click('#flLearnChatSwitch button[role=switch]');
  await page.waitForTimeout(250);
  var backOn = await page.evaluate(function () {
    var sw = document.querySelector('#flLearnChatSwitch button[role=switch]');
    var word = document.querySelector('#flChatAddLearn .fl-add-word');
    return {
      checked: sw ? sw.getAttribute('aria-checked') : '',
      item: word ? word.textContent : ''
    };
  });
  if (backOn.checked === 'true' || backOn.item.indexOf('Learning from this chat: on') !== 0) fail('settings switch did not turn learning back on ' + JSON.stringify(backOn));
  await page.click('#flLearnChatSwitch button[role=switch]');
  await page.waitForTimeout(200);
  var kept = await page.evaluate(function () {
    var sw = document.querySelector('#flLearnChatSwitch button[role=switch]');
    var small = document.querySelector('#flLearnChatSwitch small');
    var word = document.querySelector('#flChatAddLearn .fl-add-word');
    return {
      text: sw ? sw.textContent : '',
      checked: sw ? sw.getAttribute('aria-checked') : '',
      help: small ? small.textContent : '',
      item: word ? word.textContent : '',
      key: localStorage.getItem('fl_learn_off_chats')
    };
  });
  if (kept.checked !== 'true' || kept.text.indexOf('☑') === -1) fail('learn off switch ' + JSON.stringify(kept));
  if (kept.item.indexOf('Learning from this chat: off') !== 0) fail('learn item after settings ' + JSON.stringify(kept));
  if (!kept.key || kept.key.indexOf(sent.id) === -1) fail('learn key ' + JSON.stringify(kept));

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(function () {
    return document.getElementById('fl-clay-toggle') && document.getElementById('flChatSearchToggle');
  }, null, { timeout: 20000 });
  await dismissWelcome(page);
  await openSettings(page);
  var again = await page.evaluate(function () {
    var search = document.getElementById('flChatSearchToggle');
    var clayBtn = document.getElementById('fl-clay-toggle');
    return {
      search: search ? search.textContent : '',
      searchKey: localStorage.getItem('fl_searchEnabled'),
      clay: clayBtn ? clayBtn.textContent : '',
      clayKey: localStorage.getItem('fl_clay'),
      clayParent: clayBtn && clayBtn.parentElement ? clayBtn.parentElement.id : '',
      learnKey: localStorage.getItem('fl_learn_off_chats')
    };
  });
  if (again.search.indexOf('Search on') !== 0) fail('reload search ' + JSON.stringify(again));
  if (again.clay.indexOf('Clay: On') !== 0 || again.clayKey === 'off') fail('reload clay ' + JSON.stringify(again));
  if (again.clayParent !== 'flSettingsClaySlot') fail('reload clay home ' + JSON.stringify(again));
  if (!again.learnKey || again.learnKey.indexOf(sent.id) === -1) fail('reload learn key ' + JSON.stringify(again));
  console.log('RELOAD ' + JSON.stringify(again));
  await page.evaluate(function () { if (typeof window.switchTab === 'function') window.switchTab('chat'); });
  var stopped = await page.evaluate(async function () {
    state.isLocal = true;
    state.provider = 'ollama';
    var orig = window.ollamaFetch;
    window.ollamaFetch = function (path, opts) {
      return new Promise(function (resolve, reject) {
        var signal = opts && opts.signal;
        function stop() {
          var err = new Error('The user aborted');
          err.name = 'AbortError';
          reject(err);
        }
        if (signal) {
          if (signal.aborted) stop();
          else signal.addEventListener('abort', stop);
        }
      });
    };
    var input = document.getElementById('chatInput');
    input.value = 'Please wait.';
    var pending = sendMessage();
    var started = Date.now();
    while (!(window.FLHangCancel && FLHangCancel.isActive('chat')) && Date.now() - started < 4000) {
      await new Promise(function (r) { setTimeout(r, 50); });
    }
    var btn = document.getElementById('sendBtn');
    var during = {
      text: btn ? btn.textContent : '',
      stop: !!(btn && btn.classList.contains('is-stop')),
      active: !!(window.FLHangCancel && FLHangCancel.isActive('chat'))
    };
    if (btn && during.active) btn.click();
    var err = '';
    try {
      await Promise.race([
        pending,
        new Promise(function (resolve, reject) {
          setTimeout(function () { reject(new Error('stop hung')); }, 5000);
        })
      ]);
    } catch (eStop) { err = String(eStop && eStop.message || eStop); }
    window.ollamaFetch = orig;
    var after = document.getElementById('sendBtn');
    return {
      during: during,
      after: after ? after.textContent : '',
      stopClass: !!(after && after.classList.contains('is-stop')),
      err: err
    };
  });
  console.log('STOP ' + JSON.stringify(stopped));
  if (!stopped.during.active || !stopped.during.stop || stopped.during.text !== 'Stop') fail('stop during ' + JSON.stringify(stopped));
  if (stopped.stopClass || stopped.after.indexOf('Send') !== 0) fail('stop after ' + JSON.stringify(stopped));
  if (behavior.errors.length) fail('behavior page error ' + behavior.errors[0]);
  await behavior.context.close();
  await browser.close();
  server.close();
  fs.writeFileSync(path.join(shotDir, 'rects.json'), JSON.stringify(report, null, 2));
  console.log('SMOKE_OK chat controls settings v0.1');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
