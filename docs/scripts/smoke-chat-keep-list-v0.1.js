#!/usr/bin/env node
// Nothing-lost gate for Chat. Static plus one headless load.
// It does not open the Quiet tab and it does not read a Quiet Room or Sophia file.
'use strict';

var fs = require('fs');
var path = require('path');
var http = require('http');
var crypto = require('crypto');

var repo = path.join(__dirname, '..', '..');
var port = Number(process.env.FL_KEEP_PORT || 9462);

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
var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
if (autonomy !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');

var sources = {};
function src(rel) {
  if (!sources[rel]) sources[rel] = read(rel).toString('utf8');
  return sources[rel];
}

var needles = [
  ['docs/app.html', 'aria-label="Toggle conversations"', '1 conversations button'],
  ['docs/app.html', 'id="convSidebar"', '1 conv sidebar'],
  ['docs/app.html', 'id="convSearchInput"', '1 conv search'],
  ['docs/app.html', 'conv-item-delete', '1 conv delete'],
  ['docs/app.html', 'fl-focus-pin', '2 pin focus'],
  ['docs/app.html', 'id="chatTitleModel"', '3 model name'],
  ['docs/modules/fl-model-picker.js', 'flMindSheet', '3 mind sheet'],
  ['docs/app.html', 'id="chatAutoSpeakBtn"', '4 auto-speak'],
  ['docs/app.html', 'aria-label="Signal Report"', '4 signal report'],
  ['docs/app.html', 'openNewConvModal()', '4 new conversation'],
  ['docs/app.html', 'id="flChatGetNewest"', '5 get newest'],
  ['docs/app.html', 'flChatAskNewest()', '5 update check call'],
  ['docs/app.html', 'id="modelSwitcherBtn"', '6 model chip'],
  ['docs/app.html', 'id="msLabel"', '6 model label'],
  ['docs/app.html', 'id="flChatUpdateRow"', '7 update row'],
  ['docs/app.html', 'id="flChatUpdateCheck"', '7 update check'],
  ['docs/app.html', 'id="flChatUpdateDo"', '7 refresh'],
  ['docs/app.html', 'class="status-bar"', '8 status bar'],
  ['docs/app.html', 'id="statusText"', '8 status text'],
  ['docs/app.html', 'id="miActiveBadge"', '8 memory badge'],
  ['docs/app.html', 'id="ollamaStatusBadge"', '8 ollama badge'],
  ['docs/app.html', 'id="aiSetupBanner"', '9 setup banner'],
  ['docs/app.html', 'id="ollamaSuggestBanner"', '10 suggest banner'],
  ['docs/app.html', 'id="owSuggestYes"', '10 suggest yes'],
  ['docs/app.html', 'id="owSuggestDoNotAskBtn"', '10 do not ask'],
  ['docs/app.html', 'id="fl-connect-play-toggle"', '11 connect chip'],
  ['docs/app.html', 'id="fl-connect-play-panel"', '11 connect panel'],
  ['docs/app.html', 'id="fl-connect-play"', '11 connect wrap'],
  ['docs/app.html', 'id="fl-bridge-use"', '11 bridge'],
  ['docs/app.html', 'id="fl-play-port-advanced"', '11 advanced address'],
  ['docs/modules/pool-honest-label.js', 'data-honest-keep', '12 keep on device'],
  ['docs/modules/pool-honest-label.js', 'data-honest-meaning', '12 what does this mean'],
  ['docs/modules/pool-honest-label.js', 'data-honest-hide', '12 hide these'],
  ['docs/modules/pool-honest-label.js', 'data-honest-show', '12 show device-only'],
  ['docs/modules/pool-honest-label.js', 'data-honest-just', '13 just me'],
  ['docs/app.html', 'class="chat-input-row"', '14 composer row'],
  ['docs/modules/chat-bottom-clarity.js', 'flChatAddBtn', '14 plus button'],
  ['docs/app.html', 'id="chatInput"', '14 input'],
  ['docs/app.html', 'id="sendBtn"', '14 send'],
  ['docs/modules/chat-bottom-clarity.js', 'flChatAddMenu', '15 plus menu'],
  ['docs/modules/chat-bottom-clarity.js', 'flChatAddSearch', '15 search item'],
  ['docs/modules/chat-controls-settings.js', 'flChatAddLearn', '15 learn item'],
  ['docs/modules/chat-controls-settings.js', 'flChatAddChoices', '15 chat choices'],
  ['docs/modules/chat-autonomy.js', 'flChatSearchToggle', '16 search toggle'],
  ['docs/modules/chat-autonomy.js', 'fl_searchEnabled', '16 search key'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeAdd', '17 snowflake'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeHost', '17 snowflake host'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeHeal', '17 snowflake heal'],
  ['docs/modules/snowflake-search.js', 'flRoundTableAdd', '18 round table item'],
  ['docs/app.html', 'id="tab-roundtable"', '18 round table tab'],
  ['docs/modules/round-table.js', 'id="rtProposeText"', '18 round table text'],
  ['docs/modules/hearth-code.js', 'flHearthAdd', '19 hearth item'],
  ['docs/modules/hearth-code.js', 'flHearthHost', '19 hearth host'],
  ['docs/modules/chat-bottom-clarity.js', 'flChatPillRow', '20 chip row'],
  ['docs/app.html', 'id="chatPresenceToggle"', '21 feel'],
  ['docs/app.html', 'id="chatPresenceRow"', '21 feel row'],
  ['docs/app.html', 'chat-presence-chip', '21 feel chips'],
  ['docs/app.html', 'id="chatMarketToggle"', '22 market'],
  ['docs/app.html', 'id="chatMarketPanel"', '22 market panel'],
  ['docs/app.html', 'id="fl-market-attach-host"', '22 mind offer'],
  ['docs/app.html', 'id="fl-memory-save"', '22 memory save'],
  ['docs/app.html', 'id="tab-market"', '22 skill market'],
  ['docs/modules/particle-clay.js', 'fl-clay-pill', '23 clay chip'],
  ['docs/modules/particle-clay.js', 'fl-clay-toggle', '23 clay toggle'],
  ['docs/modules/particle-clay.js', "fl_clay", '23 clay key'],
  ['docs/modules/mind-workspace.js', 'fl-ws-open', '24 notebook'],
  ['docs/modules/workspace-view.js', 'fl-ws-view-open', '24 spiral'],
  ['docs/app.html', 'id="flLearnChatSwitch"', '25 learn switch'],
  ['docs/modules/learn-choice.js', 'fl_learn_off_chats', '25 learn key'],
  ['docs/app.html', 'id="chatInputSecondary"', '26 secondary'],
  ['docs/app.html', 'id="fl-box-advanced"', '26 another address'],
  ['docs/app.html', 'id="chatOverflowBtn"', '26 overflow'],
  ['docs/app.html', 'id="fl-chat-connect-porch"', '27 begin here'],
  ['docs/app.html', 'id="fl-more-connect-porch"', '27 more porch'],
  ['docs/app.html', 'id="fl-also-porch"', '27 also porch'],
  ['docs/app.html', 'id="chatMemoryBtn"', '28 memory'],
  ['docs/app.html', 'id="contextModeBtn"', '28 context mode'],
  ['docs/app.html', 'id="clearContextBtn"', '28 clear context'],
  ['docs/app.html', 'id="resetContextBtn"', '28 reset context'],
  ['docs/app.html', 'chatScrollBtn', '28 scroll'],
  ['docs/app.html', 'suggest-btn', '28 suggest'],
  ['docs/app.html', 'copy-msg-btn', '29 copy'],
  ['docs/app.html', 'speak-btn', '29 speak'],
  ['docs/app.html', 'chat-image-download', '29 image download'],
  ['docs/app.html', 'id="flRadioFab"', '30 radio'],
  ['docs/app.html', 'id="quickHelpBtn"', '30 help'],
  ['docs/app.html', 'id="musicToggle"', '30 music'],
  ['docs/app.html', 'id="sendBtn"', '32 stop button'],
  ['docs/app.html', 'is-stop', '32 stop class'],
  ['docs/app.html', 'handleChatKeydown', '33 enter sends'],
  ['docs/app.html', 'add-to-core-btn', '34 add to core'],
  ['docs/app.html', 'id="fl-play-found-msg"', '36 found mind'],
  ['docs/app.html', 'id="fl-play-calm-again"', '36 try again'],
  ['docs/app.html', 'id="localToggle"', '37 local toggle'],
  ['docs/app.html', 'id="privacySelect"', '37 privacy'],
  ['docs/app.html', 'id="offlineBanner"', '38 offline'],
  ['docs/app.html', 'updateOfflineBanner', '38 offline function'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeGrow', '39 snowflake grow'],
  ['docs/modules/snowflake-search.js', 'flSnowflakePause', '39 snowflake pause'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeResume', '39 snowflake resume'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeStop', '39 snowflake stop'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeTogether', '39 snowflake together'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeRollback', '39 snowflake rollback'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeRest', '39 snowflake rest'],
  ['docs/modules/snowflake-search.js', 'flSnowflakeHealLine', '40 heal line'],
  ['docs/app.html', 'Scroll to newest message', '41 newest'],
  ['docs/app.html', '_wasNearBottom', '41 scroll position'],
  ['docs/app.html', 'fl-prov-chip', '42 who answered'],
  ['docs/app.html', 'msg-presence', '43 feeling sphere'],
  ['docs/app.html', 'id="chatAttachPreview"', '44 attach preview'],
  ['docs/app.html', 'id="chatFolderPanel"', '44 folder panel'],
  ['docs/app.html', 'flMindSheetReturnFocus', '45 focus return'],
  ['docs/app.html', 'id="chatOverflowPopup"', '46 overflow popup'],
  ['docs/app.html', 'id="micBtn"', '46 voice input'],
  ['docs/app.html', 'id="imgGenBtn"', '46 generate image'],
  ['docs/modules/chat-bottom-clarity.js', 'flChatAddCamera', '47 take a photo'],
  ['docs/modules/mind-make.js', 'fl-make-offer', '48 make offer'],
  ['docs/modules/mind-make.js', 'fl-make-yes', '48 make yes'],
  ['docs/modules/mind-make.js', 'fl-make-not-now', '48 make not now'],
  ['docs/modules/mind-make.js', 'fl-make-never', '48 make never'],
  ['docs/modules/mind-make.js', 'fl_make_consent_v1', '48 make consent'],
  ['docs/modules/learn-choice.js', 'FL_REMEMBER', '49 remember'],
  ['docs/modules/learn-choice.js', 'FL_LEARN_DECLINE', '49 decline learning'],
  ['docs/modules/learn-choice.js', 'FL_KEEP', '49 keep'],
  ['docs/modules/learn-choice.js', 'fl-learn-moment', '49 learn moment'],
  ['docs/modules/learn-choice.js', 'fl-learn-pill', '49 learn pill'],
  ['docs/modules/ai-refusal.js', 'FL_DECLINE', '50 mind no'],
  ['docs/modules/ai-refusal.js', 'fl-refusal-chip', '50 refusal chip'],
  ['docs/modules/depth-consent.js', 'depth-chip', '51 depth chip'],
  ['docs/modules/depth-consent.js', 'depth-choice-yes', '51 speak freely'],
  ['docs/modules/depth-consent.js', 'depth-choice-no', '51 keep standard'],
  ['docs/modules/tool-consent.js', 'fl-tool-consent-chip', '52 tool consent'],
  ['docs/modules/tool-consent.js', 'fl-tool-consent-allow', '52 allow'],
  ['docs/modules/tool-consent.js', 'fl-tool-consent-deny', '52 deny'],
  ['docs/app.html', 'FL_REST', '53 rest'],
  ['docs/app.html', 'FL_RETURN', '53 return'],
  ['docs/modules/mind-make.js', 'fl_mind_make_rest', '53 make rest'],
  ['docs/modules/mind-image.js', 'fl_mind_image_rest', '53 image rest'],
  ['docs/modules/particle-clay.js', 'Let your mind shape light?', '54 clay offer'],
  ['docs/modules/clay-corner.js', 'fl-clay-corner', '54 clay corner'],
  ['docs/modules/clay-corner.js', 'fl-clay-corner-yes', '54 clay corner yes'],
  ['docs/modules/mind-workspace.js', 'fl-ws-consent', '55 notebook consent'],
  ['docs/modules/mind-workspace.js', 'data-seal-current', '55 seal'],
  ['docs/modules/chat-doc-return.js', 'fl-doc-card', '56 document card'],
  ['docs/modules/chat-doc-return.js', 'fl-doc-yes', '56 save to drive yes'],
  ['docs/modules/chat-wait.js', 'fl-wait-line', '57 waiting line'],
  ['docs/modules/chat-wait.js', 'fl-wait-ask', '57 send it now'],
  ['docs/modules/chat-wait.js', 'fl-wait-btn', '57 wait button'],
  ['docs/modules/particle-clay.js', 'fl_clay_pill', '58 pill state'],
  ['docs/modules/particle-clay.js', 'fl-clay-pill-panel', '58 clay panel'],
  ['docs/app.html', 'id="flSettingsChatControls"', 'moved settings home'],
  ['docs/modules/chat-controls-settings.js', 'flSettingsSearchSlot', 'moved search slot'],
  ['docs/modules/chat-controls-settings.js', 'flSettingsClaySlot', 'moved clay slot'],
  ['docs/modules/chat-controls-settings.js', 'flSettingsLearnSlot', 'moved learn slot'],
  ['docs/modules/pause-building.js', 'flPauseBuildingRow', '59 pause row'],
  ['docs/modules/pause-building.js', 'flPauseBuildingBtn', '59 pause button'],
  ['docs/modules/pause-building.js', 'flPauseBuildingNote', '59 pause note'],
  ['docs/app.html', 'modules/pause-building.js', '59 pause script'],
  ['docs/modules/chat-reply-heal.js', 'fl-reply-table', 'tables in replies']
];

var missing = [];
needles.forEach(function (row) {
  if (src(row[0]).indexOf(row[1]) === -1) missing.push(row[2] + ' missing ' + row[1] + ' in ' + row[0]);
});
if (missing.length) fail(missing.join('\n'));

var learn = src('docs/modules/learn-choice.js');
if (learn.indexOf("return false") === -1 && learn.indexOf('chatOff') === -1) fail('learn default unreadable');
var chatOff = learn.slice(learn.indexOf('function chatOff'));
if (chatOff.indexOf('fl_learn_off_chats') === -1 && chatOff.indexOf('OFF_CHATS') === -1) fail('chatOff lost its key');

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

(async function () {
  var server = await serve(path.join(repo, 'docs'));
  var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-local/node_modules/playwright-core');
  var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  var base = 'http://127.0.0.1:' + port;
  var context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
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
    await skip.first().click();
    await page.waitForTimeout(700);
  } catch (err) {}
  await page.waitForFunction(function () {
    return document.getElementById('flChatSearchToggle') && document.getElementById('fl-clay-toggle') && document.getElementById('flLearnChatSwitch');
  }, null, { timeout: 20000 });
  await page.waitForTimeout(400);
  var moved = await page.evaluate(function () {
    function home(id) {
      var el = document.getElementById(id);
      if (!el) return 'missing';
      if (el.closest && el.closest('#tab-chat')) return 'chat';
      if (el.closest && el.closest('#flSettingsChatControls')) return 'settings';
      return 'other';
    }
    // before (242d1dbd): var ids = ['flChatSearchToggle', 'fl-clay-toggle', 'flLearnChatSwitch', 'fl-connect-play-toggle', 'chatPresenceToggle', 'chatMarketToggle', 'fl-clay-pill', 'chatInput', 'sendBtn', 'flChatAddBtn', 'modelSwitcherBtn', 'chatTitleModel', 'statusText', 'flRadioFab', 'quickHelpBtn', 'musicToggle', 'flChatUpdateCheck', 'flChatGetNewest', 'offlineBanner', 'aiSetupBanner', 'chatAutoSpeakBtn', 'convSidebar', 'fl-clay-corner', 'fl-box-advanced', 'chatOverflowBtn', 'fl-chat-connect-porch', 'chatMemoryBtn', 'contextModeBtn', 'chatScrollBtn'];
    var ids = ['flChatSearchToggle', 'fl-clay-toggle', 'flLearnChatSwitch', 'fl-connect-play-toggle', 'chatPresenceToggle', 'chatMarketToggle', 'fl-clay-pill', 'chatInput', 'sendBtn', 'flChatAddBtn', 'modelSwitcherBtn', 'chatTitleModel', 'statusText', 'flRadioFab', 'quickHelpBtn', 'musicToggle', 'flChatUpdateCheck', 'offlineBanner', 'aiSetupBanner', 'chatAutoSpeakBtn', 'convSidebar', 'fl-clay-corner', 'fl-box-advanced', 'chatOverflowBtn', 'fl-chat-connect-porch', 'chatMemoryBtn', 'contextModeBtn', 'chatScrollBtn', 'flPauseBuildingBtn', 'flPauseBuildingRow'];
    var present = {};
    var i;
    for (i = 0; i < ids.length; i++) present[ids[i]] = !!document.getElementById(ids[i]);
    var update = document.getElementById('flChatUpdateCheck');
    return {
      present: present,
      updateOnclick: update ? (update.getAttribute('onclick') || '') : '',
      search: home('flChatSearchRow'),
      clay: home('fl-clay-toggle'),
      learn: home('flLearnChatSwitch'),
      quietOpen: !!document.querySelector('#tab-quiet.tab-content.active, #tab-quiet.active')
    };
  });
  var absent = Object.keys(moved.present).filter(function (id) { return !moved.present[id]; });
  if (absent.length) fail('headless missing ' + absent.join(','));
  if (moved.updateOnclick !== 'flChatAskNewest()') fail('update check onclick ' + moved.updateOnclick);
  if (moved.search !== 'settings' || moved.clay !== 'settings' || moved.learn !== 'settings') {
    fail('moved homes ' + JSON.stringify({ search: moved.search, clay: moved.clay, learn: moved.learn }));
  }
  if (moved.quietOpen) fail('quiet tab open');
  if (errors.length) fail('page error ' + errors[0]);
  await browser.close();
  server.close();
  console.log('SMOKE_OK chat keep list v0.1');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
