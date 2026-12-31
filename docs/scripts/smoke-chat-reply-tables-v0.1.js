#!/usr/bin/env node
// Tables in a Chat reply. Display only. Does not open the Quiet Room or a Sophia file.
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var repo = path.join(__dirname, '..', '..');

function fail(msg) {
  console.error('FAIL ' + msg);
  process.exit(1);
}

function read(rel) {
  return fs.readFileSync(path.join(repo, rel));
}

var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
if (autonomy !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');
var sw = read('sw.js');
if (!sw.equals(read('docs/sw.js'))) fail('workers differ');
// before (b8ab1e10): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(sw.toString('utf8'))) fail('cache');
// before (d1073be1): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(sw.toString('utf8'))) fail('cache');
// before (278a4d66): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(sw.toString('utf8'))) fail('cache');
// before (3382578a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(sw.toString('utf8'))) fail('cache');
// before (7f9b6ae8): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(sw.toString('utf8'))) fail('cache');
// before (70a96fe4): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(sw.toString('utf8'))) fail('cache');
// before (79454de3): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(sw.toString('utf8'))) fail('cache');
// before (9ab5847b): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(sw.toString('utf8'))) fail('cache');
// before (b31ab882): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(sw.toString('utf8'))) fail('cache');
if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(sw.toString('utf8'))) fail('cache');
if (read('docs/app.html').toString('utf8').indexOf("const FL_VERSION = '5.79.45'") === -1) fail('FL_VERSION');

var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-149/node_modules/playwright-core');
var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

var replyA = '| Tool | Where |\n|---|---|\n| Search | Settings |\n| Clay | Settings |';
var replyB = '```\n| Tool | Where |\n|---|---|\n| Search | Settings |\n```';
var replyC = '| Room | Place | Note | Count |\n|---|:---:|---|---:|\n| Chat | Settings | Search | 12 |\n| Clay | Dock | Notebook | 4 |';
var wide = '| Room | Place | Note | Count |\n|---|:---:|---|---:|\n| ChatSettingsNotebookSpiralPresenceMarket | centered-token | SearchTheWebFromThisChatReply | 1200 |';

(async function () {
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  var page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto('about:blank');
  await page.addStyleTag({ path: path.join(repo, 'docs/css/chat-polish.css') });
  await page.addScriptTag({ path: path.join(repo, 'docs/modules/chat-reply-heal.js') });
  var result = await page.evaluate(function (samples) {
    function paint(text) {
      var host = document.createElement('div');
      host.className = 'chat-message';
      var span = document.createElement('span');
      host.appendChild(span);
      var lane = document.createElement('div');
      lane.className = 'chat-messages';
      lane.style.width = '320px';
      lane.style.maxWidth = '100%';
      lane.appendChild(host);
      document.body.appendChild(lane);
      window.FLChatReply.renderAssistant(span, text, '');
      return host;
    }
    function cells(row) {
      return Array.prototype.map.call(row.children, function (cell) {
        return (cell.textContent || '').replace(/[\t\n]+$/g, '');
      });
    }
    var problems = [];
    var a = paint(samples.replyA);
    var table = a.querySelector('table.fl-reply-table');
    var wrap = a.querySelector('.fl-reply-table-wrap');
    if (!table || !wrap) problems.push('reply A has no table');
    if (a.querySelectorAll('table').length !== 1) problems.push('reply A table count');
    if ((a.querySelector('.fl-reply-answer').textContent || '').indexOf('|') !== -1) problems.push('reply A still shows pipes');
    var head = table ? cells(table.querySelector('thead tr')) : [];
    var body = table ? Array.prototype.map.call(table.querySelectorAll('tbody tr'), cells) : [];
    if (head.join('|') !== 'Tool|Where') problems.push('header ' + head.join('|'));
    if (body.length !== 2 || body[0].join('|') !== 'Search|Settings' || body[1].join('|') !== 'Clay|Settings') {
      problems.push('body ' + JSON.stringify(body));
    }
    var spoken = window.FLChatReply.answerText(a);
    if (spoken !== 'Tool\tWhere\nSearch\tSettings\nClay\tSettings\n') problems.push('answerText ' + JSON.stringify(spoken));
    if (spoken.trim() !== 'Tool\tWhere\nSearch\tSettings\nClay\tSettings') problems.push('trimmed copy ' + JSON.stringify(spoken.trim()));

    var html = paint('| A | B |\n|---|---|\n| <b>no</b> | <img src=x> |');
    var htmlCell = html.querySelector('td');
    if (!htmlCell || htmlCell.querySelector('b, img, script')) problems.push('html became an element');
    if (!htmlCell || htmlCell.textContent.indexOf('<b>no</b>') === -1) problems.push('html text missing');

    var bold = paint('| Name | Note |\n|---|---|\n| **bold** | plain |');
    if (!bold.querySelector('td strong')) problems.push('cell bold missing');

    var b = paint(samples.replyB);
    var pre = b.querySelector('pre.fl-reply-pre');
    if (!pre || pre.textContent.indexOf('| Tool | Where |') === -1) problems.push('fence lost its pipes');
    if (b.querySelector('table')) problems.push('fence became a table');

    var c = paint(samples.replyC);
    var ctable = c.querySelector('table.fl-reply-table');
    if (!ctable || ctable.querySelectorAll('thead th').length !== 4) problems.push('reply C columns');
    var aligns = ctable ? Array.prototype.map.call(ctable.querySelectorAll('tbody tr:first-child td'), function (td) {
      return td.style.textAlign;
    }) : [];
    if (aligns.join(',') !== 'left,center,left,right') problems.push('align ' + aligns.join(','));

    var plain = paint('use a | pipe here');
    if (plain.querySelector('table')) problems.push('a pipe sentence became a table');

    var kept = paint('**bold** word\n- one\n- two\n\n> a quote\n\n`code`');
    if (!kept.querySelector('strong')) problems.push('bold missing');
    if (!kept.querySelector('ul li')) problems.push('list missing');
    if (!kept.querySelector('blockquote')) problems.push('quote missing');
    if (!kept.querySelector('code')) problems.push('code missing');

    var thought = paint('<think>hidden</think>\nHello');
    var details = thought.querySelector('details.fl-thoughts');
    var answer = thought.querySelector('.fl-reply-answer');
    if (!details || details.textContent.indexOf('hidden') === -1) problems.push('think fold missing');
    if (!answer || answer.textContent.indexOf('hidden') !== -1) problems.push('think leaked into the answer');
    if (!answer || answer.textContent.indexOf('Hello') === -1) problems.push('answer lost Hello');

    var wideHost = paint(samples.wide);
    var wideWrap = wideHost.querySelector('.fl-reply-table-wrap');
    var pageWide = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    var scrolls = wideWrap && wideWrap.scrollWidth > wideWrap.clientWidth + 8;
    if (!scrolls) problems.push('wide table did not scroll inside its wrapper ' + (wideWrap ? wideWrap.scrollWidth + '/' + wideWrap.clientWidth : 'none'));
    if (pageWide) problems.push('page grew sideways ' + document.documentElement.scrollWidth);

    return { ok: problems.length === 0, problems: problems };
  }, { replyA: replyA, replyB: replyB, replyC: replyC, wide: wide });
  await browser.close();
  if (!result.ok) fail(result.problems.join('; '));
  console.log('SMOKE_OK chat reply tables v0.1');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
