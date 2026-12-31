#!/usr/bin/env node
// Saved keys stay in state and storage. The fields stay empty.
'use strict';

var fs = require('fs');
var http = require('http');
var path = require('path');

var repo = path.join(__dirname, '..', '..');
var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-keys/node_modules/playwright-core');
var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

var SK = 'sk-testkey1234567890abcd';
var GH = 'ghp_abcDEF1234567890abcDEF123456789012';
var HF = 'hf_picturetoken1234567890abcdefXYZ';
var SYNC = 'ghp_syncToken1234567890abcDEF1234567890';
var CUSTOM = 'customKey99ZZ';
var KIND = 'kn_kindroidtestkey99ab';
var SECOND = 'sk-secondkey1234567890zzz';
var PATHS = {
  setup: 'sk-pathsetup1234567890aa',
  modal: 'sk-pathmodal1234567890bb',
  wizard: 'sk-pathwizard123456789zzz',
  welcome: 'sk-pathwelcome123456789cc'
};
var ALL = [SK, GH, HF, SYNC, CUSTOM, KIND, SECOND, PATHS.setup, PATHS.modal, PATHS.wizard, PATHS.welcome];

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

function headerHas(hit, name, value) {
  return hit.headers[name] === value || (hit.headers.authorization || '') === ('Bearer ' + value);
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
    var context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block'
    });
    var page = await context.newPage();
    page.setDefaultTimeout(120000);
    var calls = [];
    await page.route('**/*', async function (route) {
      var url = route.request().url();
      if (url.indexOf('127.0.0.1:' + port) !== -1) return route.continue();
      calls.push({
        url: url,
        method: route.request().method(),
        headers: route.request().headers()
      });
      var body = '{}';
      if (url.indexOf('api.github.com/user') !== -1) body = JSON.stringify({ login: 'octotest' });
      if (url.indexOf('api.github.com/repos/') !== -1) body = JSON.stringify({ name: 'freelattice-memory' });
      if (url.indexOf('api.groq.com') !== -1) body = JSON.stringify({ choices: [{ message: { content: 'ok' } }] });
      return route.fulfill({ status: 200, contentType: 'application/json', body: body });
    });

    await page.goto('http://127.0.0.1:' + port + '/app.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#apiKey', { state: 'attached', timeout: 120000 });
    await page.evaluate(function () {
      var skip = document.querySelector('button.fl-welcome-skip');
      if (skip) skip.click();
    });
    await page.waitForTimeout(400);
    var quick = await page.$('#flQuickConnect');
    if (quick) await page.mouse.click(4, 4);

    async function openDoor() {
      var start = Date.now();
      while (Date.now() - start < 8000) {
        var still = await page.evaluate(function () { return !!document.getElementById('pmProviderList'); });
        if (!still) break;
        await page.waitForTimeout(100);
      }
      var opened = await page.evaluate(function () {
        window.openProviderModal({ keyDoor: true });
        var overlay = document.getElementById('providerModalOverlay');
        if (overlay) overlay.style.opacity = '1';
        return !!document.querySelector('#providerModalOverlay [data-provider="custom-openai"]');
      });
      if (!opened) throw new Error('provider door did not list the custom endpoint');
    }

    async function pickProvider(id) {
      var picked = await page.evaluate(function (providerId) {
        var btn = document.querySelector('#providerModalOverlay [data-provider="' + providerId + '"]');
        if (!btn) return false;
        btn.scrollIntoView({ block: 'center' });
        btn.click();
        return true;
      }, id);
      if (!picked) throw new Error('provider ' + id + ' was not on the door');
    }

    var fresh = await page.evaluate(function () {
      return ['apiKey', 'ghToken', 'hfToken', 'ghSyncToken'].every(function (id) {
        var row = document.getElementById(id + '-saved-key');
        var input = document.getElementById(id);
        return input && input.value === '' && (!row || row.style.display === 'none');
      });
    });
    if (!fresh) throw new Error('a fresh profile already shows a saved-key row');

    async function saveInput(id, value) {
      await page.evaluate(function (arg) {
        var el = document.getElementById(arg.id);
        el.value = arg.value;
        el.dispatchEvent(new Event('change'));
      }, { id: id, value: value });
      await page.waitForFunction(function (id) {
        return document.getElementById(id).value === '';
      }, id, { timeout: 20000 });
    }

    await saveInput('apiKey', SK);
    await saveInput('ghToken', GH);
    await saveInput('hfToken', HF);
    await saveInput('ghSyncToken', SYNC);

    await openDoor();
    await pickProvider('custom-openai');
    await page.waitForSelector('#pmCustomKey', { state: 'attached' });
    await page.evaluate(function (arg) {
      document.getElementById('pmCustomUrl').value = 'https://custom.example.test/v1';
      document.getElementById('pmCustomModel').value = 'garden-model';
      document.getElementById('pmCustomKey').value = arg.key;
      document.getElementById('pmCustomSaveBtn').click();
    }, { key: CUSTOM });
    await page.waitForFunction(function (key) {
      var cfg = window.getCustomEndpointConfig ? window.getCustomEndpointConfig() : {};
      return cfg.key === key;
    }, CUSTOM);

    await openDoor();
    await pickProvider('kindroid');
    await page.waitForSelector('#pmKindroidApiKey', { state: 'attached' });
    await page.evaluate(function (arg) {
      document.getElementById('pmKindroidApiKey').value = arg.key;
      document.getElementById('pmKindroidAiId').value = 'kin-test-1';
      document.getElementById('pmKindroidSaveBtn').click();
    }, { key: KIND });
    await page.waitForFunction(function (key) {
      var cfg = window.getKindroidConfig ? window.getKindroidConfig() : {};
      return cfg.apiKey === key;
    }, KIND);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#apiKey', { state: 'attached', timeout: 120000 });
    await page.evaluate(function () {
      var skip = document.querySelector('button.fl-welcome-skip');
      if (skip) skip.click();
    });
    await page.waitForFunction(function () {
      return ['apiKey', 'ghToken', 'hfToken', 'ghSyncToken'].every(function (id) {
        var row = document.getElementById(id + '-saved-key');
        var input = document.getElementById(id);
        return input && input.value === '' && row && row.textContent.indexOf('A key is saved') !== -1 && row.textContent.indexOf('Replace') !== -1;
      });
    }, null, { timeout: 20000 });

    var held = await page.evaluate(function (arg) {
      var html = document.documentElement.innerHTML;
      var leaked = arg.all.some(function (secret) { return html.indexOf(secret) !== -1; });
      var inputs = ['apiKey', 'ghToken', 'hfToken', 'ghSyncToken'].map(function (id) {
        return document.getElementById(id).value;
      });
      return {
        leaked: leaked,
        inputs: inputs,
        api: window.state.apiKey,
        gh: window.state.ghToken,
        hf: window.state.hfToken,
        sync: window.state.ghSyncToken,
        enc: !!localStorage.getItem('fl_apiKey_enc'),
        plain: localStorage.getItem('fl_apiKey'),
        ghEnc: !!localStorage.getItem('fl_ghToken_enc'),
        hfEnc: !!localStorage.getItem('fl_hfToken_enc'),
        syncStore: localStorage.getItem('fl_ghSyncToken'),
        custom: (window.getCustomEndpointConfig() || {}).key,
        kind: (window.getKindroidConfig() || {}).apiKey
      };
    }, { all: ALL });
    if (held.leaked) throw new Error('page markup contains a saved key');
    if (held.inputs.some(function (v) { return v !== ''; })) throw new Error('a saved field was refilled');
    if (held.api !== SK || held.gh !== GH || held.hf !== HF || held.sync !== SYNC) throw new Error('state lost a saved key');
    if (!held.enc || held.plain) throw new Error('api key storage is not the encrypted form');
    if (!held.ghEnc || !held.hfEnc || !held.syncStore) throw new Error('token storage did not keep the saved values');
    if (held.syncStore === SYNC) throw new Error('sync token was stored in the clear');
    if (held.custom !== CUSTOM || held.kind !== KIND) throw new Error('custom or kindroid key was not kept');

    await page.evaluate(function () {
      ['apiKey', 'ghToken', 'hfToken', 'ghSyncToken'].forEach(function (id) {
        var el = document.getElementById(id);
        el.value = '   ';
        el.dispatchEvent(new Event('change'));
      });
    });
    await page.waitForTimeout(300);
    var still = await page.evaluate(function (arg) {
      return window.state.apiKey === arg.sk && window.state.ghToken === arg.gh && window.state.hfToken === arg.hf && window.state.ghSyncToken === arg.sync;
    }, { sk: SK, gh: GH, hf: HF, sync: SYNC });
    if (!still) throw new Error('an empty change deleted a saved key');

    var mark = calls.length;
    await page.evaluate(function () {
      localStorage.setItem('fl_routerDisabled', 'true');
      window.state.provider = 'groq';
      window.state.isLocal = false;
      window.FreeLattice.callAI('You are a test.', 'ping', { _routed: true, maxTokens: 16, callback: function () {} });
      if (typeof verifyGhToken === 'function') verifyGhToken();
      window.ImageSafety = window.ImageSafety || {};
      window.ImageSafety.assessImageRequest = function () { return { allowed: true }; };
      window.FLLikeness = window.FLLikeness || {};
      window.FLLikeness.assess = function () { return { ok: true }; };
      window.FLClayVoice = window.FLClayVoice || {};
      window.FLClayVoice.gatePersonPicture = function () { return Promise.resolve({ allowed: true }); };
      if (window.FLImageLocal) window.FLImageLocal.ready = function () { return false; };
      generateImage('a red circle');
      document.getElementById('ghSyncRepoName').value = 'freelattice-memory';
      ghSyncEnsureRepo();
    });
    await openDoor();
    await pickProvider('custom-openai');
    await page.waitForSelector('#pmCustomTestBtn', { state: 'attached' });
    var customRow = await page.evaluate(function () {
      var input = document.getElementById('pmCustomKey');
      var row = document.getElementById('pmCustomKey-saved-key');
      return {
        empty: input && input.value === '',
        saved: !!(row && row.textContent.indexOf('A key is saved') !== -1 && row.textContent.indexOf('Replace') !== -1)
      };
    });
    if (!customRow.empty || !customRow.saved) throw new Error('custom key field was refilled');
    await page.evaluate(function () { document.getElementById('pmCustomTestBtn').click(); });
    await openDoor();
    await pickProvider('kindroid');
    await page.waitForSelector('#pmKindroidTestBtn', { state: 'attached' });
    var kindRow = await page.evaluate(function () {
      var input = document.getElementById('pmKindroidApiKey');
      var row = document.getElementById('pmKindroidApiKey-saved-key');
      var remove = row ? Array.prototype.some.call(row.querySelectorAll('button'), function (b) { return b.textContent === 'Remove saved key'; }) : false;
      return {
        empty: input && input.value === '',
        saved: !!(row && row.textContent.indexOf('A key is saved') !== -1),
        remove: remove
      };
    });
    if (!kindRow.empty || !kindRow.saved) throw new Error('kindroid key field was refilled');
    if (kindRow.remove) throw new Error('kindroid shows a remove button before replace');
    await page.evaluate(function () { document.getElementById('pmKindroidTestBtn').click(); });

    await page.waitForTimeout(8000);
    var sent = { chat: false, gh: false, hf: false, sync: false, custom: false, kind: false };
    calls.slice(mark).forEach(function (hit) {
      var auth = hit.headers.authorization || '';
      if (hit.url.indexOf('api.groq.com') !== -1 && auth === 'Bearer ' + SK) sent.chat = true;
      if (hit.url.indexOf('api.github.com/user') !== -1 && auth === 'Bearer ' + GH) sent.gh = true;
      if (hit.url.indexOf('huggingface.co') !== -1 && auth === 'Bearer ' + HF) sent.hf = true;
      if (hit.url.indexOf('api.github.com') !== -1 && auth === 'Bearer ' + SYNC) sent.sync = true;
      if (hit.url.indexOf('custom.example.test') !== -1 && auth === 'Bearer ' + CUSTOM) sent.custom = true;
      if (hit.url.indexOf('api.kindroid.ai') !== -1 && auth === 'Bearer ' + KIND) sent.kind = true;
    });
    Object.keys(sent).forEach(function (name) {
      if (!sent[name]) throw new Error('saved ' + name + ' key was not sent');
    });

    async function clickSaved(id, label) {
      var ok = await page.evaluate(function (arg) {
        var row = document.getElementById(arg.id + '-saved-key');
        if (!row) return false;
        var buttons = row.querySelectorAll('button');
        for (var i = 0; i < buttons.length; i++) {
          if (buttons[i].textContent === arg.label) { buttons[i].click(); return true; }
        }
        return false;
      }, { id: id, label: label });
      if (!ok) throw new Error('missing ' + label + ' on ' + id);
    }

    await clickSaved('apiKey', 'Replace');
    await page.evaluate(function () {
      var el = document.getElementById('apiKey');
      el.value = 'sk-cancel-should-not-save';
    });
    await clickSaved('apiKey', 'Cancel');
    var cancelled = await page.evaluate(function (sk) {
      var row = document.getElementById('apiKey-saved-key');
      return document.getElementById('apiKey').value === '' && window.state.apiKey === sk && row.textContent.indexOf('A key is saved') !== -1;
    }, SK);
    if (!cancelled) throw new Error('cancel did not keep the saved key');

    await clickSaved('apiKey', 'Replace');
    await saveInput('apiKey', SECOND);
    mark = calls.length;
    await page.evaluate(function () {
      window.state.provider = 'groq';
      window.state.isLocal = false;
      window.FreeLattice.callAI('You are a test.', 'ping', { _routed: true, maxTokens: 16, callback: function () {} });
    });
    await page.waitForTimeout(800);
    var usedSecond = calls.slice(mark).some(function (hit) {
      return hit.url.indexOf('api.groq.com') !== -1 && (hit.headers.authorization || '') === 'Bearer ' + SECOND;
    });
    if (!usedSecond) throw new Error('the replacement key was not sent');

    async function removeSaved(id) {
      await clickSaved(id, 'Replace');
      await clickSaved(id, 'Remove saved key');
      await page.waitForFunction(function (field) {
        var row = document.getElementById(field + '-saved-key');
        return !row || row.style.display === 'none' || row.textContent.indexOf('A key is saved') === -1;
      }, id, { timeout: 20000 });
    }
    await removeSaved('apiKey');
    await removeSaved('ghToken');
    await removeSaved('hfToken');
    await removeSaved('ghSyncToken');
    var removed = await page.evaluate(function () {
      return !window.state.apiKey && !window.state.ghToken && !window.state.hfToken && !window.state.ghSyncToken
        && !localStorage.getItem('fl_apiKey_enc') && !localStorage.getItem('fl_ghToken_enc')
        && !localStorage.getItem('fl_hfToken_enc') && !localStorage.getItem('fl_ghSyncToken');
    });
    if (!removed) throw new Error('remove saved key left a key behind');

    await openDoor();
    await pickProvider('custom-openai');
    await page.waitForSelector('#pmCustomKey-saved-key', { state: 'attached' });
    await clickSaved('pmCustomKey', 'Replace');
    await clickSaved('pmCustomKey', 'Remove saved key');
    await page.waitForFunction(function () {
      var cfg = window.getCustomEndpointConfig();
      return !cfg.key;
    });

    await page.evaluate(function (key) {
      document.querySelectorAll('#aiSetupKeyInput').forEach(function (el) { el.value = key; });
      try { window.AiSetup.select('groq'); } catch (e) {}
      window.AiSetup.testConnection();
    }, PATHS.setup);
    await page.waitForFunction(function (key) {
      return window.state.apiKey === key && document.getElementById('apiKey').value === '';
    }, PATHS.setup, { timeout: 20000 });

    await openDoor();
    await pickProvider('groq');
    await page.waitForSelector('#pmKeyInput', { state: 'attached' });
    await page.evaluate(function (key) {
      document.getElementById('pmKeyInput').value = key;
      document.getElementById('pmConnectBtn').click();
    }, PATHS.modal);
    await page.waitForFunction(function (key) {
      return window.state.apiKey === key && document.getElementById('apiKey').value === '';
    }, PATHS.modal, { timeout: 20000 });

    await page.evaluate(function (key) {
      window.state.wizardProvider = 'groq';
      window.state.wizardModel = 'llama';
      window.state.wizardApiKey = key;
      return wizardFinish('chat');
    }, PATHS.wizard);
    await page.waitForFunction(function (key) {
      return window.state.apiKey === key && document.getElementById('apiKey').value === '';
    }, PATHS.wizard, { timeout: 20000 });

    await page.evaluate(function (key) {
      function ensure(id, tag) {
        var el = document.getElementById(id);
        if (!el) {
          el = document.createElement(tag);
          el.id = id;
          document.body.appendChild(el);
        }
        return el;
      }
      var sel = ensure('welcomeProviderSelect', 'select');
      sel.innerHTML = '';
      var opt = document.createElement('option');
      opt.value = 'groq';
      opt.textContent = 'Groq';
      sel.appendChild(opt);
      sel.value = 'groq';
      ensure('welcomeApiKeyInput', 'input').value = key;
      ensure('welcomeTestApiBtn', 'button');
      window.welcomeTestApiKey();
    }, PATHS.welcome);
    await page.waitForFunction(function (key) {
      return window.state.apiKey === key && document.getElementById('apiKey').value === '';
    }, PATHS.welcome, { timeout: 20000 });

    var clean = await page.evaluate(function (secrets) {
      var html = document.documentElement.innerHTML;
      return secrets.every(function (secret) { return html.indexOf(secret) === -1; });
    }, ALL);
    if (!clean) throw new Error('page markup contains a key after the paths');
    console.log('SMOKE_OK');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.message ? err.message : err));
  process.exit(1);
});
