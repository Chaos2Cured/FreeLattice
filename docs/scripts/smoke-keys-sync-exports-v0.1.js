#!/usr/bin/env node
// Copies that leave this computer hide recognized keys. Local rows stay.
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');

var repo = path.join(__dirname, '..', '..');
var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-keys/node_modules/playwright-core');
var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

var SK = 'sk-testkey1234567890abcd';
var GH = 'ghp_abcDEF1234567890abcDEF123456789012';
var CUSTOM = 'customKey99ZZ';
var SYNC = 'ghp_syncToken1234567890abcDEF1234567890';
var KEPT = '[kept on this device]';
var SECRETS = [SK, GH, CUSTOM, SYNC];

function fnv(text) {
  var h = 2166136261;
  var s = String(text || '');
  var i;
  for (i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function decodeB64(b64) {
  return Buffer.from(String(b64).replace(/\s+/g, ''), 'base64').toString('utf8');
}

function b64json(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64');
}

function assertHidden(label, text) {
  SECRETS.forEach(function (secret) {
    if (text.indexOf(secret) !== -1) throw new Error(label + ' still contains a key');
  });
  if (text.indexOf(KEPT) === -1) throw new Error(label + ' did not hide a key');
}

function serve() {
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var rel = decodeURIComponent((req.url || '/').split('?')[0]);
      var file = path.join(repo, 'docs', rel);
      if (!file.startsWith(path.join(repo, 'docs'))) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, function (err, buf) {
        if (err) { res.writeHead(404); res.end('missing'); return; }
        var type = rel.endsWith('.js') ? 'text/javascript'
          : rel.endsWith('.css') ? 'text/css'
          : rel.endsWith('.json') ? 'application/json'
          : 'text/html; charset=utf-8';
        res.writeHead(200, { 'Content-Type': type });
        res.end(buf);
      });
    });
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
}

async function boot(browser, port, abortHide) {
  var context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block'
  });
  var page = await context.newPage();
  page.setDefaultTimeout(120000);
  await page.route('**/*', async function (route) {
    var url = route.request().url();
    if (abortHide && url.indexOf('backup-keys-home.js') !== -1) return route.abort();
    if (url.indexOf('127.0.0.1:' + port) !== -1) return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.goto('http://127.0.0.1:' + port + '/app.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#apiKey', { state: 'attached', timeout: 120000 });
  await page.evaluate(function () {
    var skip = document.querySelector('button.fl-welcome-skip');
    if (skip) skip.click();
  });
  await page.waitForFunction(function () {
    return window.state && window.state.db && window.FLMemoryFile && window.LatticeExport;
  }, null, { timeout: 60000 });
  return { context: context, page: page };
}

(async function () {
  var server = await serve();
  var port = server.address().port;
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  var pushed = {};
  var puts = [];
  try {
    var session = await boot(browser, port, false);
    var page = session.page;
    await page.route('**/*', async function (route) {
      var req = route.request();
      var url = req.url();
      if (url.indexOf('127.0.0.1:' + port) !== -1) return route.continue();
      if (url.indexOf('https://api.github.com/user') === 0 && req.method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ login: 'octotest' }) });
      }
      if (url.indexOf('/contents/') !== -1) {
        var filePath = decodeURIComponent(url.split('/contents/')[1].split('?')[0]);
        if (req.method() === 'PUT') {
          var body = {};
          try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
          pushed[filePath] = body.content || '';
          puts.push(filePath);
          return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ content: { sha: 'abc' } }) });
        }
        if (!pushed[filePath]) return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ content: pushed[filePath], encoding: 'base64', sha: 'abc' })
        });
      }
      if (url.indexOf('https://api.github.com/repos/octotest/') === 0) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'freelattice-memory', private: true }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    var chatText = 'ordinary garden ' + SK + ' and ' + GH + ' plus ' + CUSTOM;
    var expectedHash = fnv('user\n' + chatText);
    await page.evaluate(function (arg) {
      localStorage.setItem('fl_customEndpoint', JSON.stringify({ url: 'https://custom.example.test/v1', model: 'garden', key: arg.custom }));
      window.state.ghSyncToken = arg.sync;
      document.getElementById('ghSyncRepoName').value = 'freelattice-memory';
      window.state.memorySummary = 'ordinary summary ' + arg.text;
      window.state.customSystemPrompt = 'ordinary prompt ' + arg.text;
      window.state.suggestions = [{ text: 'ordinary suggestion ' + arg.text }];
      window.state.chatHistory = [{ role: 'user', content: arg.text }];
      return dbPut('conversations', { id: 'conv-keep', name: 'ordinary garden', updatedAt: 1 }).then(function () {
        return dbPut('messages', { id: 7, conversationId: 'conv-keep', role: 'user', content: arg.text });
      });
    }, { text: chatText, custom: CUSTOM, sync: SYNC });

    puts.length = 0;
    await page.evaluate(function () { return ghSyncPush(); });
    ['memory/summary.json', 'memory/conversations.json', 'settings/system-prompts.json', 'agent/personality.json', 'settings/config.json'].forEach(function (name) {
      if (puts.indexOf(name) === -1) throw new Error('sync did not write ' + name);
    });
    ['memory/summary.json', 'memory/conversations.json', 'settings/system-prompts.json', 'agent/personality.json'].forEach(function (name) {
      var text = decodeB64(pushed[name]);
      assertHidden(name, text);
      if (text.indexOf('ordinary') === -1) throw new Error(name + ' lost ordinary text');
    });
    var convText = decodeB64(pushed['memory/conversations.json']);
    if (convText.indexOf('conv-keep') === -1 || convText.indexOf('"id": 7') === -1 && convText.indexOf('"id":7') === -1) {
      throw new Error('sync dropped a record id');
    }
    var configText = decodeB64(pushed['settings/config.json']);
    SECRETS.forEach(function (secret) {
      if (configText.indexOf(secret) !== -1) throw new Error('sync config contains a key');
    });

    var localBeforePull = await page.evaluate(function () {
      return dbGet('conversations', 'conv-keep').then(function (conv) {
        return dbGet('messages', 7).then(function (msg) {
          return { conv: conv.content || conv.name, msg: msg && msg.content, summary: window.state.memorySummary, chat: window.state.chatHistory[0].content };
        });
      });
    });
    if (localBeforePull.msg.indexOf(SK) === -1 || localBeforePull.summary.indexOf(SK) === -1 || localBeforePull.chat.indexOf(SK) === -1) {
      throw new Error('local data changed before pull');
    }

    await page.evaluate(function () { return ghSyncPull(); });
    var localAfterPull = await page.evaluate(function () {
      return dbGet('conversations', 'conv-keep').then(function (conv) {
        return dbGet('messages', 7).then(function (msg) {
          return { msg: msg && msg.content, summary: window.state.memorySummary };
        });
      });
    });
    if (!localAfterPull.msg || localAfterPull.msg.indexOf(SK) === -1) throw new Error('pull replaced the local message');
    if (localAfterPull.summary.indexOf(SK) === -1) throw new Error('pull replaced the local summary');

    var vaultReady = false;
    for (var attempt = 0; attempt < 20 && !vaultReady; attempt++) {
      vaultReady = await page.evaluate(function (row) {
        return indexedDB.databases().then(function (list) {
          var has = list.some(function (db) { return db.name === 'FreeLatticeMemory'; });
          if (!has) return false;
          return new Promise(function (resolve) {
            var req = indexedDB.open('FreeLatticeMemory');
            req.onerror = function () { resolve(false); };
            req.onsuccess = function () {
              var db = req.result;
              if (!db.objectStoreNames.contains('conversations')) { resolve(false); return; }
              var tx = db.transaction('conversations', 'readwrite');
              tx.objectStore('conversations').put(row);
              tx.oncomplete = function () { resolve(true); };
              tx.onerror = function () { resolve(false); };
            };
          });
        });
      }, { id: 'vault-1', messages: [{ role: 'user', content: chatText }] });
      if (!vaultReady) await page.waitForTimeout(500);
    }
    if (!vaultReady) throw new Error('memory vault database was not ready');

    await page.evaluate(function () {
      window.__blobs = [];
      var orig = URL.createObjectURL;
      URL.createObjectURL = function (blob) {
        window.__blobs.push(blob);
        return orig.call(URL, blob);
      };
    });
    await page.evaluate(function () { return window.eval('MemoryIndex.exportVault()'); });
    var vaultText = await page.evaluate(function () {
      var blobs = window.__blobs || [];
      return Promise.all(blobs.map(function (blob) { return blob.text(); })).then(function (texts) {
        return texts.filter(function (text) { return text.indexOf('FreeLatticeMemoryVault_v4') !== -1; });
      });
    });
    if (!vaultText.length) throw new Error('vault export did not write a file');
    var wrapper = JSON.parse(vaultText[0]);
    if (wrapper.encrypted !== false) throw new Error('new vault file still says encrypted');
    if (wrapper.encoding !== 'base64') throw new Error('vault file has no base64 encoding label');
    if (!wrapper.note || wrapper.note.indexOf('not encrypted') === -1) throw new Error('vault note is not honest');
    var vaultBody = decodeB64(wrapper.data);
    assertHidden('vault', vaultBody);
    if (vaultBody.indexOf('vault-1') === -1 || vaultBody.indexOf('ordinary') === -1) throw new Error('vault lost ordinary text or its id');
    var vaultLocal = await page.evaluate(function () {
      return new Promise(function (resolve) {
        var req = indexedDB.open('FreeLatticeMemory');
        req.onsuccess = function () {
          var tx = req.result.transaction('conversations', 'readonly');
          var get = tx.objectStore('conversations').get('vault-1');
          get.onsuccess = function () { resolve(get.result && get.result.messages && get.result.messages[0].content); };
        };
      });
    });
    if (!vaultLocal || vaultLocal.indexOf(SK) === -1) throw new Error('vault export rewrote the stored conversation');

    function vaultFile(id, content, encrypted) {
      return JSON.stringify({
        format: 'FreeLatticeMemoryVault_v4',
        encrypted: encrypted,
        data: b64json({ conversations: [{ id: id, messages: [{ role: 'user', content: content }] }] })
      });
    }
    var importNotes = await page.evaluate(function (payload) {
      var notes = [];
      var origToast = window.showToast;
      window.showToast = function (msg) {
        notes.push(String(msg).slice(0, 180));
        if (typeof origToast === 'function') origToast(msg);
      };
      var oldFile = new File([payload.oldFile], 'old.json', { type: 'application/json' });
      var neuFile = new File([payload.newFile], 'new.json', { type: 'application/json' });
      return oldFile.text().then(function (text) {
        var parsed = JSON.parse(text);
        var decoded = JSON.parse(decodeURIComponent(escape(atob(parsed.data))));
        notes.push('old-id ' + (decoded.conversations && decoded.conversations[0] && decoded.conversations[0].id));
        return window.eval('MemoryIndex.importVault')({ target: { files: [oldFile], value: '' } });
      }).then(function () {
        return window.eval('MemoryIndex.importVault')({ target: { files: [neuFile], value: '' } });
      }).then(function () { return notes; }, function (err) {
        notes.push('threw ' + (err && err.message ? err.message : err));
        return notes;
      });
    }, {
      oldFile: vaultFile('old-vault', 'ordinary old garden', true),
      newFile: vaultFile('new-vault', 'ordinary new garden', false)
    });
    var imported = await page.evaluate(function () {
      return new Promise(function (resolve) {
        var req = indexedDB.open('FreeLatticeMemory');
        req.onerror = function () { resolve({ rows: [], error: 'open' }); };
        req.onsuccess = function () {
          var tx = req.result.transaction('conversations', 'readonly');
          var all = tx.objectStore('conversations').getAll();
          all.onsuccess = function () {
            var raw = all.result || [];
            var opener = window.FLChatVault && window.FLChatVault.openAll
              ? window.FLChatVault.openAll('FreeLatticeMemory/conversations', raw)
              : Promise.resolve(raw);
            opener.then(function (opened) {
              resolve({
                rows: (opened || []).map(function (row) {
                  var content = row && row.messages && row.messages[0] && row.messages[0].content;
                  return { id: row && row.id, content: content || '' };
                })
              });
            }, function () { resolve({ rows: [], error: 'openAll' }); });
          };
          all.onerror = function () { resolve({ rows: [], error: 'get' }); };
        };
      });
    });
    var oldRow = (imported.rows || []).filter(function (row) { return row.id === 'old-vault'; })[0];
    var newRow = (imported.rows || []).filter(function (row) { return row.id === 'new-vault'; })[0];
    if (!oldRow || oldRow.content !== 'ordinary old garden' || !newRow || newRow.content !== 'ordinary new garden') {
      var note = (importNotes || []).join(' | ');
      var ids = (imported.rows || []).map(function (row) { return row.id + ':len' + String((row.content || '').length); }).join(',');
      SECRETS.forEach(function (secret) {
        note = note.split(secret).join('[key]');
        ids = ids.split(secret).join('[key]');
      });
      throw new Error('old and new vault files did not both import (' + note.slice(0, 220) + ') rows ' + ids.slice(0, 220));
    }

    var memory = await page.evaluate(function () {
      window.showSaveFilePicker = function () {
        var err = new Error('cancel');
        err.name = 'AbortError';
        return Promise.reject(err);
      };
      window.__files = [];
      var orig = window.LatticeExport.exportArchive;
      window.LatticeExport.exportArchive = function (opts) {
        window.__files.push(opts && opts.chat ? opts.chat : null);
        return orig.apply(this, arguments);
      };
      return window.FLMemoryFile.exportCopy().then(function (copy) {
        return copy.file.text().then(function (exportText) {
          return window.FLMemoryFile.save().then(function () {
            return { exportText: exportText, chats: window.__files, local: window.state.chatHistory[0].content };
          }, function () {
            return { exportText: exportText, chats: window.__files, local: window.state.chatHistory[0].content };
          });
        });
      });
    });
    if (memory.local !== chatText) throw new Error('memory file export changed the local chat');
    if (!memory.chats || memory.chats.length < 2) throw new Error('memory file did not hide both save and export');
    memory.chats.forEach(function (rows) {
      if (!rows || !rows[0]) throw new Error('memory file wrote no chat row');
      if (rows[0].hash !== expectedHash) throw new Error('memory file hash changed');
      if (rows[0].content.indexOf('ordinary') === -1) throw new Error('memory file lost ordinary text');
      assertHidden('memory file', rows[0].content);
    });
    assertHidden('memory export', memory.exportText);
    if (memory.exportText.indexOf(expectedHash) === -1) throw new Error('exported memory file lost the hash');

    await session.context.close();

    var blocked = await boot(browser, port, true);
    var quiet = blocked.page;
    var blockedPuts = [];
    await quiet.route('**/*', async function (route) {
      var url = route.request().url();
      if (url.indexOf('backup-keys-home.js') !== -1) return route.abort();
      if (url.indexOf('127.0.0.1:' + port) !== -1) return route.continue();
      if (url.indexOf('/contents/') !== -1 && route.request().method() === 'PUT') blockedPuts.push('put');
      if (url.indexOf('https://api.github.com/user') === 0) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ login: 'octotest' }) });
      }
      if (url.indexOf('https://api.github.com/repos/') === 0) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'freelattice-memory' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await quiet.evaluate(function (arg) {
      window.state.ghSyncToken = arg.sync;
      document.getElementById('ghSyncRepoName').value = 'freelattice-memory';
      window.state.memorySummary = 'ordinary summary ' + arg.text;
      window.state.chatHistory = [{ role: 'user', content: arg.text }];
      window.__archiveCalls = 0;
      window.__blobs = [];
      var origUrl = URL.createObjectURL;
      URL.createObjectURL = function (blob) {
        window.__blobs.push(blob);
        return origUrl.call(URL, blob);
      };
      var orig = window.LatticeExport.exportArchive;
      window.LatticeExport.exportArchive = function () {
        window.__archiveCalls += 1;
        return orig.apply(this, arguments);
      };
    }, { text: chatText, sync: SYNC });
    await quiet.evaluate(function () { return ghSyncPush(); });
    if (blockedPuts.length) throw new Error('a sync was sent without key hiding');
    var blockedVault = false;
    for (var n = 0; n < 20 && !blockedVault; n++) {
      blockedVault = await quiet.evaluate(function (row) {
        return indexedDB.databases().then(function (list) {
          if (!list.some(function (db) { return db.name === 'FreeLatticeMemory'; })) return false;
          return new Promise(function (resolve) {
            var req = indexedDB.open('FreeLatticeMemory');
            req.onsuccess = function () {
              var db = req.result;
              if (!db.objectStoreNames.contains('conversations')) { resolve(false); return; }
              var tx = db.transaction('conversations', 'readwrite');
              tx.objectStore('conversations').put(row);
              tx.oncomplete = function () { resolve(true); };
              tx.onerror = function () { resolve(false); };
            };
            req.onerror = function () { resolve(false); };
          });
        });
      }, { id: 'vault-blocked', messages: [{ role: 'user', content: chatText }] });
      if (!blockedVault) await quiet.waitForTimeout(500);
    }
    if (!blockedVault) throw new Error('memory vault database was not ready when hiding was unavailable');
    if (blockedVault) {
      await quiet.evaluate(function () { return window.eval('MemoryIndex.exportVault()'); });
      var leakedVault = await quiet.evaluate(function (secret) {
        return Promise.all((window.__blobs || []).map(function (blob) { return blob.text(); })).then(function (texts) {
          return texts.some(function (text) { return text.indexOf(secret) !== -1; });
        });
      }, SK);
      if (leakedVault) throw new Error('vault export wrote a key without hiding');
    }
    var archiveCalls = await quiet.evaluate(function () {
      window.showSaveFilePicker = function () {
        var err = new Error('cancel');
        err.name = 'AbortError';
        return Promise.reject(err);
      };
      return window.FLMemoryFile.save().then(function () { return 'saved'; }, function () { return 'save-rejected'; }).then(function (status) {
        return window.FLMemoryFile.exportCopy().then(function () { return status + ' export-ok'; }, function () { return status + ' export-rejected'; });
      }).then(function (status) {
        return { status: status, calls: window.__archiveCalls, local: window.state.chatHistory[0].content };
      });
    });
    if (archiveCalls.calls !== 0) throw new Error('memory file wrote without key hiding');
    if (archiveCalls.local.indexOf(SK) === -1) throw new Error('local chat changed when hiding was unavailable');
    await blocked.context.close();
    console.log('SMOKE_OK');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.message ? err.message : err));
  process.exit(1);
});
