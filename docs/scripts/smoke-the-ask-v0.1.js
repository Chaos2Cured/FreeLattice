#!/usr/bin/env node
// v-the-ask-v0.1 smoke. Checks docs/the-ask.html, the public page for FreeLattice's open-access ask.
// Reads files only. No network, no browser, no new dependencies.
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var root = path.join(__dirname, '..', '..');
var failures = 0;
var checks = 0;
function ok(cond, name) {
  checks++;
  if (!cond) { failures++; console.error('FAIL ' + name); }
}
function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }

var PAGE = 'docs/the-ask.html';
ok(fs.existsSync(path.join(root, PAGE)), 'page exists: ' + PAGE);
if (!fs.existsSync(path.join(root, PAGE))) { console.error('the-ask smoke: ' + failures + ' failed'); process.exit(1); }
var html = read(PAGE);

// Data block: one JSON block, clearly marked for editing.
var dm = /<script type="application\/json" id="the-ask-data">([\s\S]*?)<\/script>/.exec(html);
ok(!!dm, 'data block present');
var data = null;
try { data = JSON.parse(dm[1]); } catch (e) { data = null; }
ok(!!data, 'data block parses as JSON');
ok(/EDIT HERE/.test(html), 'data block is marked EDIT HERE');
data = data || { asks: [], coloradoAsks: [], recipients: [], updates: [] };

var lm = /<script type="text\/plain" id="letter-colorado">([\s\S]*?)<\/script>/.exec(html);
ok(!!lm, 'letter block present');
var letter = lm ? lm[1] : '';

// The five asks: present in the data, in the letter, and in the no-script copy.
ok(Array.isArray(data.asks) && data.asks.length === 5, 'five asks in the data block');
var askStarts = [
  'Open-weight models stay legal to publish, download, and run',
  'Local compute and personal hardware are protected.',
  'Safety claims are independently and transparently verified.',
  'Small and open developers are not locked out by compliance costs.',
  'Public money supports open options.'
];
askStarts.forEach(function (s, i) {
  ok((data.asks[i] || '').indexOf(s) === 0, 'ask ' + (i + 1) + ' starts "' + s.slice(0, 32) + '..."');
  ok(letter.indexOf((i + 1) + '. ' + (data.asks[i] || '@@')) >= 0, 'ask ' + (i + 1) + ' is verbatim in the letter');
});
var noscript = (/<noscript>([\s\S]*?)<\/noscript>/.exec(html) || [0, ''])[1];
(data.asks || []).forEach(function (a, i) { ok(noscript.indexOf(a) >= 0, 'ask ' + (i + 1) + ' is in the no-script copy'); });
ok(Array.isArray(data.coloradoAsks) && data.coloradoAsks.length === 4, 'four Colorado asks in the data block');
(data.coloradoAsks || []).forEach(function (a, i) { ok(letter.indexOf('- ' + a) >= 0, 'Colorado ask ' + (i + 1) + ' is verbatim in the letter'); });

// Contact: present, and the only email address on the page.
var CONTACT = 'realchaos2cured@gmail.com';
ok(data.contact === CONTACT, 'contact email is in the data block');
ok(html.indexOf('mailto:' + CONTACT) >= 0, 'contact email is a mailto link');
var emails = html.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
ok(emails.length > 0 && emails.every(function (e) { return e.toLowerCase() === CONTACT; }), 'no email address on the page except ' + CONTACT + ' (found: ' + emails.filter(function (e) { return e.toLowerCase() !== CONTACT; }).join(', ') + ')');
ok(!/@[a-z0-9.-]*(coleg\.gov|state\.co\.us|house\.gov|senate\.gov)|governorpolis@/i.test(html), 'no official email domain or address on the page');
ok(!/\b(street|avenue|ave\.|blvd|apt\.?|suite|po box|zip code)\b\s*\d|\b\d{3,5}\s+[A-Z][a-z]+\s+(st|street|ave|avenue|rd|road|dr|drive|ln|lane|way|ct|court)\b/i.test(letter + JSON.stringify(data)), 'no street address in the letter or data');

// Wording: the verified FreeLattice claims, and never "no servers".
ok(!/\bno servers?\b/i.test(html), 'the words "no servers" are absent');
ok(/keeps no copy of anyone's conversations on our servers/.test(html), 'honest conversations line is present');
ok(/MIT license/.test(html) && /no paywall/.test(html) && /needs no account/.test(html) && /runs offline with Ollama/i.test(html), 'MIT, no paywall, no account, offline with Ollama are present');
ok(/privacy\.html/.test(html), 'links to the privacy page');
ok(!/sentien|conscious|self-aware|\bAI minds?\b/i.test(html), 'no sentience or mind claims');
ok(!/\bthreat|\bor else\b|\bdemand\b/i.test(html), 'no threats or demands');

// Laws and sources.
['SB 26-189', 'HB 26-1263', 'Conversational Artificial Intelligence Service Operator Requirements', 'H.R. 10152', 'SAFE AI', 'discussion draft', 'Section 703', 'January 3, 2027', 'reintroduced'].forEach(function (s) {
  ok(html.indexOf(s) >= 0, 'page mentions: ' + s);
});
['https://leg.colorado.gov/bills/sb26-189', 'https://leg.colorado.gov/bills/hb26-1263', 'https://coag.gov/ai/', 'https://www.congress.gov/bill/119th-congress/house-bill/10152/text', 'https://www.nextgov.com/artificial-intelligence/2026/12/bipartisan-house-proposal-looks-create-frontier-ai-safety-requirements/417586/'].forEach(function (u) {
  ok(html.indexOf('href="' + u + '"') >= 0, 'official source linked: ' + u);
});

// Who received it: names and roles, dated, with a spot for more.
var rec = data.recipients || [];
var sent = rec.filter(function (r) { return r.status === 'sent'; });
ok(sent.length >= 7, 'at least seven recipients are logged as sent');
['Coleman', 'Bacon', 'Roberts', 'Frizell', 'Caldwell', 'Marchman', 'Carter'].forEach(function (n) {
  ok(sent.some(function (r) { return r.who.indexOf(n) >= 0 && r.date === '2026-12-08'; }), 'sent log has ' + n + ' on 2026-12-08');
});
ok(rec.every(function (r) { return r.who && r.role && (r.status === 'sent' || r.status === 'pending') && (r.status !== 'sent' || /^\d{4}-\d{2}-\d{2}$/.test(r.date || '')); }), 'every recipient has who, role, a status, and a date when sent');
// v-the-ask-v0.2 (Dec 8, 2026, 3:52 PM MT): nine Colorado leaders in the first batch, including the Governor. Added checks only.
ok(sent.length >= 9, 'at least nine recipients are logged as sent');
['Polis', 'Mabrey'].forEach(function (n) {
  ok(sent.some(function (r) { return r.who.indexOf(n) >= 0 && r.date === '2026-12-08'; }), 'sent log has ' + n + ' on 2026-12-08');
});
ok(rec.some(function (r) { return /Majority Leader-designate/.test(r.role) && /prime sponsor of HB 26-1263/i.test(r.role); }), 'Mabrey role names the HB 26-1263 prime sponsorship and Majority Leader-designate');
ok(rec.some(function (r) { return /Congress/.test(r.group || '') && r.status === 'pending'; }), 'the federal row is still pending');
ok((data.updates || []).some(function (u) { return /nine Colorado leaders, including the Governor/.test(u.text || ''); }), 'an update says letters went to nine Colorado leaders, including the Governor');
ok(rec.every(function (r) { return Object.keys(r).every(function (k) { return ['who', 'role', 'group', 'status', 'date', 'via'].indexOf(k) >= 0; }); }), 'recipient rows hold only names, roles and dates (no contact fields)');
ok(html.indexOf('id="receivedBox"') >= 0, 'received section is on the page');

// Updates log: present, dated, first entry is Dec 8, 2026, append-only by shape.
var ups = data.updates || [];
ok(html.indexOf('id="updatesList"') >= 0 && html.indexOf('id="updates"') >= 0, 'updates log is on the page');
ok(ups.length >= 1, 'at least one update');
ok(ups.every(function (u) { return /^\d{4}-\d{2}-\d{2}$/.test(u.date || '') && u.text; }), 'every update has a date and text');
// before (the-ask v0.1, Dec 8 2026): ok(ups[0] && ups[0].date === '2026-12-08' && /Letters sent to Colorado leaders/.test(ups[0].text), 'first update is Dec 8, 2026: letters sent to Colorado leaders');
ok(ups[0] && ups[0].date === '2026-12-08' && /Letters sent to (nine )?Colorado leaders/.test(ups[0].text), 'first update is Dec 8, 2026: letters sent to Colorado leaders');
var dates = ups.map(function (u) { return u.date; });
ok(dates.every(function (d, i) { return i === 0 || d >= dates[i - 1]; }), 'updates are in date order, oldest first (new lines go at the end)');

// "Use these words".
ok(/id="use"/.test(html) && /Please copy this letter/.test(html), 'use-these-words section is present');

// Public-page rules: no trackers, no third-party scripts, no network calls.
ok(!/<script[^>]+\ssrc=/i.test(html), 'no external script tags');
ok(!/<link[^>]+rel=["']?(stylesheet|preload|prefetch|preconnect)/i.test(html), 'no external stylesheet or preconnect');
ok(!/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b/.test(html.replace(/<noscript>[\s\S]*?<\/noscript>/, '')), 'no network calls in the page script');
ok(!/google-analytics|googletagmanager|gtag\(|fbq\(|hotjar|segment\.com|plausible|matomo|doubleclick/i.test(html), 'no tracker names');
ok(/<link rel="canonical" href="https:\/\/freelattice\.com\/the-ask\.html">/.test(html), 'canonical link');
ok(/<meta name="viewport"/.test(html) && /<html lang="en">/.test(html), 'viewport and language are set');
ok(/<a class="skip"/.test(html) && /<main /.test(html), 'skip link and main landmark');

// The page script runs on a tiny stand-in DOM and draws every list.
(function () {
  var sm = /<script>\n\/\* v-the-ask-v0\.1[\s\S]*?<\/script>/.exec(html);
  ok(!!sm, 'page script found');
  if (!sm) return;
  var code = sm[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
  var byId = {};
  function node(tag) {
    var n = { tag: tag, children: [], className: '', textContent: '', attrs: {}, listeners: {}, style: {} };
    n.appendChild = function (c) { n.children.push(c); return c; };
    n.insertBefore = function (c) { n.children.push(c); return c; };
    n.setAttribute = function (k, v) { n.attrs[k] = v; };
    n.removeAttribute = function (k) { delete n.attrs[k]; };
    n.addEventListener = function (ev, fn) { n.listeners[ev] = fn; };
    return n;
  }
  ['main', 'lastUpdated', 'asksList', 'coLead', 'coAsksList', 'letterBox', 'receivedBox', 'updatesList'].forEach(function (id) { byId[id] = node('x'); });
  byId['the-ask-data'] = { textContent: dm[1] };
  byId['letter-colorado'] = { textContent: letter };
  var doc = {
    getElementById: function (id) { return byId[id]; },
    createElement: node,
    createTextNode: function (t) { return { text: t }; },
    createRange: function () { return { selectNodeContents: function () {} }; }
  };
  var sandbox = { document: doc, window: { getSelection: function () { return { removeAllRanges: function () {}, addRange: function () {} }; } }, navigator: {}, URL: { createObjectURL: function () { return 'blob:x'; } }, Blob: function () {}, console: console };
  sandbox.window.document = doc;
  var threw = null;
  try { vm.runInNewContext(code, sandbox); } catch (e) { threw = e; }
  ok(!threw, 'page script runs without an error' + (threw ? ': ' + threw.message : ''));
  ok(byId.asksList.children.length === 5, 'script draws five asks');
  ok(byId.coAsksList.children.length === 4, 'script draws four Colorado asks');
  ok(byId.receivedBox.children.length >= 1, 'script draws the received log');
  ok(byId.updatesList.children.length === ups.length, 'script draws every update');
  ok(byId.letterBox.children.length === 3, 'script draws the letter and its buttons');
  ok(/2026|December/.test(byId.lastUpdated.textContent), 'script sets the last-updated date');
})();

// Wiring: sitemap and one quiet link from an existing page.
ok(/<loc>https:\/\/freelattice\.com\/the-ask\.html<\/loc>/.test(read('docs/sitemap.xml')), 'sitemap.xml lists the-ask.html');
ok(/href="the-ask\.html"/.test(read('docs/index.html')), 'docs/index.html links to the-ask.html');

if (failures) { console.error('the-ask smoke: ' + failures + ' of ' + checks + ' checks failed'); process.exit(1); }
console.log('SMOKE_OK the-ask v0.1 (' + checks + ' checks)');
