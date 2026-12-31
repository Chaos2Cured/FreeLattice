#!/usr/bin/env node
// Smoke: a paired mind can push, open a PR and merge, and the person
// has a real Pause building button (v-bridge-ship-pause-v0.1).
// Throwaway HOME and throwaway git projects. Never touches the real
// ~/.freelattice. Never opens the Quiet Room.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn, spawnSync, execFileSync } = require('child_process');

const docs = path.join(__dirname, '..');
const repo = path.join(docs, '..');
const BRIDGE = path.join(repo, 'tools', 'agent-bridge.js');
const src = fs.readFileSync(BRIDGE, 'utf8');

assert.ok(src.indexOf('/code/git/push') !== -1, 'push route');
assert.ok(src.indexOf('/code/git/pr') !== -1, 'pr route');
assert.ok(src.indexOf('/code/git/merge') !== -1, 'merge route');
assert.ok(src.indexOf('/code/pause') !== -1, 'pause route');
assert.ok(src.indexOf('// before (2fea566a):   // Read and search are free. Write/patch/commit need approval.') !== -1, 'read before-comment');
assert.ok(src.indexOf('// before (2fea566a):   // POST /code/git/commit: stage and commit (local only; this bridge never pushes)') !== -1, 'commit before-comment');
assert.ok(src.indexOf('// before (2fea566a): // execFileSync argument arrays only. The bridge still never pushes.') !== -1, 'spawn before-comment');
assert.ok(!/\bexecSync\s*\(/.test(src), 'no execSync( in the bridge');
assert.ok(!/\bexec\s*\(/.test(src), 'no exec( in the bridge');
assert.ok(/const BRIDGE_HOST = '127\.0\.0\.1';/.test(src), 'loopback only');
assert.ok(/if \(\/\^\\\/code\\\/git\\\/\(push\|pr\|merge\)\$\/\.test\(pathname\)\) return 'commit';/.test(src), 'ship routes use commit');
assert.ok(/const BRIDGE_SCOPES = \['read', 'write', 'patch', 'test', 'commit', 'wallet', 'manage', 'secrets', 'share'\];/.test(src), 'scopes unchanged');
assert.ok(fs.readFileSync(path.join(repo, 'docs/app.html')).equals(fs.readFileSync(path.join(repo, 'index.html'))), 'page twins');
assert.ok(fs.readFileSync(path.join(repo, 'docs/sw.js')).equals(fs.readFileSync(path.join(repo, 'sw.js'))), 'worker twins');
// before (65073206): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.77';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.77');
// before (b8ab1e10): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.78';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.78');
// before (d1073be1): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.79';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.79');
// before (278a4d66): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.80';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.80');
// before (3382578a): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.81';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.81');
// before (7f9b6ae8): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.82';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.82');
// before (70a96fe4): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.83';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.83');
// before (79454de3): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.84';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.84');
// before (9ab5847b): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.85';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.85');
// before (b31ab882): assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.86';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.86');
assert.ok(/const CACHE_NAME = 'freelattice-v5\.79\.87';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'cache 5.79.87');
const autonomy = crypto.createHash('md5').update(fs.readFileSync(path.join(repo, 'docs/library/AUTONOMY.md'))).digest('hex');
assert.strictEqual(autonomy, '09a4f1a286226e37089a93df42df0106', 'AUTONOMY.md untouched');
execFileSync(process.execPath, ['--check', BRIDGE]);
execFileSync(process.execPath, ['--check', path.join(repo, 'docs/modules/pause-building.js')]);

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on('error', reject);
  });
}

function req(port, opts, body) {
  return new Promise((resolve) => {
    const r = http.request({
      host: '127.0.0.1', port, method: opts.method || 'GET', path: opts.path || '/',
      headers: opts.headers || {}
    }, (res) => {
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { buf += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(buf); } catch (e) {}
        resolve({ status: res.statusCode, json, text: buf });
      });
    });
    r.on('error', (e) => resolve({ status: 0, error: e, json: null, text: '' }));
    if (body !== undefined) r.write(typeof body === 'string' ? body : JSON.stringify(body));
    r.end();
  });
}

function gitProject(dir) {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'smoke@freelattice.local'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Smoke'], { cwd: dir });
  execFileSync('git', ['config', 'commit.gpgsign', 'false'], { cwd: dir });
  fs.writeFileSync(path.join(dir, 'README.md'), 'smoke\n');
  execFileSync('git', ['add', '--', 'README.md'], { cwd: dir });
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: dir });
}

function branchOf(dir) {
  return execFileSync('git', ['branch', '--show-current'], { cwd: dir, encoding: 'utf8' }).trim();
}

function headOf(dir) {
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
}

function pathWithoutGh(orig) {
  return String(orig || '').split(path.delimiter).filter((dir) => {
    if (!dir) return false;
    try {
      return !fs.existsSync(path.join(dir, 'gh')) && !fs.existsSync(path.join(dir, 'gh.exe'));
    } catch (e) { return true; }
  }).join(path.delimiter);
}

const children = new Set();
function startBridge(env, cwd) {
  const child = spawn(process.execPath, [BRIDGE], { env, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  const h = { child, out: '' };
  child.stdout.on('data', (c) => { h.out += c.toString(); });
  child.stderr.on('data', (c) => { h.out += c.toString(); });
  h.ready = async () => {
    for (let i = 0; i < 200 && !/Pairing code:/.test(h.out); i++) await new Promise((r) => setTimeout(r, 25));
    if (!/Pairing code:/.test(h.out)) throw new Error('bridge did not pair\n' + h.out.slice(-1500));
  };
  h.stop = () => new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once('exit', () => resolve());
    child.kill();
  });
  return h;
}

function contentType(file) {
  const ext = path.extname(file);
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

function serve(dir, port) {
  return new Promise((resolve) => {
    const server = http.createServer((reqst, res) => {
      let urlPath = decodeURIComponent(String(reqst.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/app.html';
      if (/quiet|sophia/i.test(urlPath)) {
        res.statusCode = 404;
        res.end('closed');
        return;
      }
      const file = path.normalize(path.join(dir, urlPath));
      if (file.indexOf(dir) !== 0) { res.statusCode = 403; res.end('no'); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.statusCode = 404; res.end('missing'); return; }
        res.setHeader('content-type', contentType(file));
        res.end(buf);
      });
    });
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

(async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-ship-pause-'));
  const home = path.join(tmp, 'home');
  const proj = path.join(tmp, 'proj');
  const bare = path.join(tmp, 'bare.git');
  const lonely = path.join(tmp, 'lonely');
  const prDir = path.join(tmp, 'prproj');
  const prBare = path.join(tmp, 'prbare.git');
  fs.mkdirSync(home);
  gitProject(proj);
  gitProject(lonely);
  gitProject(prDir);
  execFileSync('git', ['init', '--bare', '-q', bare]);
  execFileSync('git', ['remote', 'add', 'origin', bare], { cwd: proj });
  execFileSync('git', ['init', '--bare', '-q', prBare]);
  execFileSync('git', ['remote', 'add', 'origin', prBare], { cwd: prDir });
  execFileSync('git', ['push', '-q', '-u', 'origin', 'HEAD'], { cwd: prDir });
  execFileSync('git', ['remote', 'set-url', 'origin', 'https://github.com/smoke/repo.git'], { cwd: prDir });

  const port = await freePort();
  const env = Object.assign({}, process.env, {
    HOME: home, USERPROFILE: home, FL_PORT: String(port), FL_PROJECT: proj,
    PATH: pathWithoutGh(process.env.PATH), GIT_TERMINAL_PROMPT: '0'
  });
  delete env.FL_BRIDGE_EPHEMERAL;
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  delete env.CODEBERG_TOKEN;

  let bridge = null;
  const done = async (code) => {
    for (const c of children) { try { c.kill(); } catch (e) {} }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
    process.exit(code);
  };
  const fail = (e) => {
    console.error('FAIL', e && e.stack || e);
    if (bridge) console.error(bridge.out.slice(-2000));
    done(1);
  };
  process.on('uncaughtException', fail);
  process.on('unhandledRejection', fail);

  try {
    bridge = startBridge(env, proj);
    await bridge.ready();
    const token = fs.readFileSync(path.join(home, '.freelattice', 'agent-bridge-token'), 'utf8').trim();
    const GOOD = 'https://freelattice.com';
    const EVIL = 'https://evil.example';
    const tok = (extra) => Object.assign({ 'Content-Type': 'application/json', 'X-FL-Bridge-Token': token }, extra || {});

    const cli = spawnSync(process.execPath, [BRIDGE, '--add-root', 'lonely', lonely], { env, cwd: proj, encoding: 'utf8' });
    assert.strictEqual(cli.status, 0, 'add lonely root ' + cli.stdout + cli.stderr);
    const cliPr = spawnSync(process.execPath, [BRIDGE, '--add-root', 'prproj', prDir], { env, cwd: proj, encoding: 'utf8' });
    assert.strictEqual(cliPr.status, 0, 'add pr root ' + cliPr.stdout + cliPr.stderr);

    for (const p of ['/code/git/push', '/code/git/pr', '/code/git/merge', '/code/pause']) {
      const stranger = await req(port, { method: 'POST', path: p, headers: { 'Content-Type': 'application/json' } }, { title: 'x', pr: 1, paused: true });
      assert.strictEqual(stranger.status, 401, 'stranger 401 ' + p);
    }
    const strangerGet = await req(port, { method: 'GET', path: '/code/pause' });
    assert.strictEqual(strangerGet.status, 401, 'stranger GET pause 401');
    const share = await req(port, { method: 'GET', path: '/share/consent', headers: tok({ Origin: GOOD }) });
    assert.strictEqual(share.status, 200, 'paired share poll stays up ' + share.text);
    const evil = await req(port, { method: 'POST', path: '/code/git/push', headers: tok({ Origin: EVIL }) }, {});
    assert.strictEqual(evil.status, 403, 'evil origin 403');

    const wrote = await req(port, { method: 'POST', path: '/code/write', headers: tok({ Origin: GOOD }) }, { path: 'note.txt', content: 'hello from the paired mind\n' });
    assert.strictEqual(wrote.status, 200, 'write ' + wrote.text);
    const committed = await req(port, { method: 'POST', path: '/code/git/commit', headers: tok({ Origin: GOOD }) }, { message: 'ship the note', files: ['note.txt'] });
    assert.strictEqual(committed.status, 200, 'commit ' + committed.text);
    assert.ok(committed.json && committed.json.commit, 'commit sha');
    const branch = branchOf(proj);
    const pushed = await req(port, { method: 'POST', path: '/code/git/push', headers: tok({ Origin: GOOD }) }, {});
    assert.strictEqual(pushed.status, 200, 'push status');
    assert.strictEqual(pushed.json && pushed.json.ok, true, 'push ok ' + pushed.text);
    assert.strictEqual(pushed.json.pushed, true, 'pushed');
    const remoteHead = execFileSync('git', ['--git-dir', bare, 'rev-parse', 'refs/heads/' + branch], { encoding: 'utf8' }).trim();
    assert.strictEqual(remoteHead, headOf(proj), 'bare remote has the commit');

    const lonelyHead = headOf(lonely);
    const lonelyReadme = fs.readFileSync(path.join(lonely, 'README.md'), 'utf8');
    const noRemote = await req(port, { method: 'POST', path: '/code/git/push', headers: tok({ Origin: GOOD }) }, { root: 'lonely' });
    assert.strictEqual(noRemote.status, 200, 'no-remote status');
    assert.strictEqual(noRemote.json && noRemote.json.ok, false, 'no-remote not ok');
    assert.ok(noRemote.json.note && noRemote.json.note.indexOf('No git remote') !== -1, 'no-remote note ' + noRemote.text);
    assert.strictEqual(headOf(lonely), lonelyHead, 'lonely HEAD unchanged');
    assert.strictEqual(fs.readFileSync(path.join(lonely, 'README.md'), 'utf8'), lonelyReadme, 'lonely file unchanged');

    const pr = await req(port, { method: 'POST', path: '/code/git/pr', headers: tok({ Origin: GOOD }) }, { title: 'Smoke title', root: 'prproj' });
    assert.strictEqual(pr.status, 200, 'pr status');
    assert.strictEqual(pr.json && pr.json.ok, false, 'pr not opened');
    assert.ok(pr.json.note && pr.json.note.indexOf('No gh login and no token') !== -1, 'pr note ' + pr.text);
    const merge = await req(port, { method: 'POST', path: '/code/git/merge', headers: tok({ Origin: GOOD }) }, { pr: 1, root: 'prproj' });
    assert.strictEqual(merge.status, 200, 'merge status');
    assert.strictEqual(merge.json && merge.json.ok, false, 'merge not done');
    assert.ok(merge.json.note && merge.json.note.indexOf('merge was not done') !== -1, 'merge note ' + merge.text);

    const paused = await req(port, { method: 'POST', path: '/code/pause', headers: tok({ Origin: GOOD }) }, { paused: true, by: 'person' });
    assert.strictEqual(paused.status, 200, 'pause status');
    assert.strictEqual(paused.json && paused.json.paused, true, 'paused');
    assert.strictEqual(paused.json.by, 'person', 'paused by person ' + paused.text);

    const fileBefore = fs.readFileSync(path.join(proj, 'note.txt'), 'utf8');
    const headBefore = headOf(proj);
    const bareBefore = execFileSync('git', ['--git-dir', bare, 'rev-parse', 'refs/heads/' + branch], { encoding: 'utf8' }).trim();
    for (const call of [
      { path: '/code/write', body: { path: 'pause-probe.txt', content: 'should not land\n' } },
      { path: '/code/patch', body: { path: 'note.txt', find: 'hello', replace: 'CHANGED' } },
      { path: '/code/git/commit', body: { message: 'should be held', files: ['note.txt'] } },
      { path: '/code/git/push', body: {} }
    ]) {
      const held = await req(port, { method: 'POST', path: call.path, headers: tok({ Origin: GOOD }) }, call.body);
      assert.strictEqual(held.status, 200, call.path + ' status ' + held.text);
      assert.strictEqual(held.json && held.json.held, true, call.path + ' held ' + held.text);
    }
    assert.ok(!fs.existsSync(path.join(proj, 'pause-probe.txt')), 'paused write did not create a file');
    assert.strictEqual(fs.readFileSync(path.join(proj, 'note.txt'), 'utf8'), fileBefore, 'paused patch did not change the file');
    assert.strictEqual(headOf(proj), headBefore, 'paused commit did not move HEAD');
    assert.strictEqual(execFileSync('git', ['--git-dir', bare, 'rev-parse', 'refs/heads/' + branch], { encoding: 'utf8' }).trim(), bareBefore, 'paused push did not move the remote');

    const stillRead = await req(port, { method: 'GET', path: '/code/read?path=note.txt', headers: tok({ Origin: GOOD }) });
    assert.strictEqual(stillRead.status, 200, 'read while paused');
    assert.ok(stillRead.json && String(stillRead.json.content || '').indexOf('hello') !== -1, 'read body while paused');
    const stillStatus = await req(port, { method: 'GET', path: '/code/git/status', headers: tok({ Origin: GOOD }) });
    assert.strictEqual(stillStatus.status, 200, 'status while paused');
    assert.strictEqual(stillStatus.json && stillStatus.json.paused, true, 'status says paused');
    assert.ok(Array.isArray(stillStatus.json.remotes) && stillStatus.json.remotes.indexOf('origin') !== -1, 'status remotes');
    assert.ok(stillStatus.json.ship && stillStatus.json.ship.gh === false && stillStatus.json.ship.token === false, 'status ship flags');

    const cliResume = await req(port, { method: 'POST', path: '/code/pause', headers: tok() }, { paused: false });
    assert.strictEqual(cliResume.json && cliResume.json.paused, true, 'cli cannot clear a person pause ' + cliResume.text);
    assert.strictEqual(cliResume.json.by, 'person', 'still the person');
    const resumed = await req(port, { method: 'POST', path: '/code/pause', headers: tok({ Origin: GOOD }) }, { paused: false, by: 'person' });
    assert.strictEqual(resumed.json && resumed.json.paused, false, 'resume from the button ' + resumed.text);
    const after = await req(port, { method: 'POST', path: '/code/write', headers: tok({ Origin: GOOD }) }, { path: 'after.txt', content: 'building again\n' });
    assert.strictEqual(after.status, 200, 'write after resume ' + after.text);
    assert.strictEqual(fs.readFileSync(path.join(proj, 'after.txt'), 'utf8'), 'building again\n', 'write landed after resume');

    const again = await req(port, { method: 'POST', path: '/code/pause', headers: tok({ Origin: GOOD }) }, { paused: true });
    assert.strictEqual(again.json && again.json.paused, true, 'pause again');
    await bridge.stop();
    bridge = startBridge(env, proj);
    await bridge.ready();
    const token2 = fs.readFileSync(path.join(home, '.freelattice', 'agent-bridge-token'), 'utf8').trim();
    const afterRestart = await req(port, { method: 'GET', path: '/code/pause', headers: { 'X-FL-Bridge-Token': token2, Origin: GOOD } });
    assert.strictEqual(afterRestart.json && afterRestart.json.paused, true, 'pause survives restart ' + afterRestart.text);
    assert.strictEqual(afterRestart.json.by, 'person', 'still the person after restart');
    await bridge.stop();

    const pagePort = await freePort();
    const server = await serve(docs, pagePort);
    const pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-149/node_modules/playwright-core');
    const chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const browser = await pw.chromium.launch({
      executablePath: chromePath,
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader']
    });
    const base = 'http://127.0.0.1:' + pagePort;
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: 'block'
    });
    await context.route('**/*', (route) => {
      const url = route.request().url();
      const lower = url.toLowerCase();
      if (route.request().resourceType() === 'document' && (lower.indexOf('quiet') !== -1 || lower.indexOf('sophia') !== -1)) return route.abort();
      if (url.indexOf(base) !== 0) return route.abort();
      return route.continue();
    });
    const page = await context.newPage();
    await page.goto(base + '/app.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => typeof window.switchTab === 'function', null, { timeout: 20000 });
    const skip = page.locator('button.fl-welcome-skip');
    try {
      await skip.first().waitFor({ state: 'visible', timeout: 12000 });
      await page.evaluate(() => {
        var btn = document.querySelector('button.fl-welcome-skip');
        if (btn) btn.click();
      });
      await page.waitForTimeout(600);
    } catch (err) {}
    await page.waitForFunction(() => {
      var overlay = document.getElementById('flWelcomeOverlay');
      return !overlay || overlay.offsetParent === null || getComputedStyle(overlay).display === 'none';
    }, null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => { window.switchTab('chat'); });
    await page.waitForFunction(() => {
      var tab = document.getElementById('tab-chat');
      var btn = document.getElementById('flPauseBuildingBtn');
      return tab && tab.classList.contains('active') && btn && btn.getBoundingClientRect().height >= 44;
    }, null, { timeout: 10000 });

    async function layout() {
      return page.evaluate(() => {
        function hit(sel) {
          var el = document.querySelector(sel);
          if (!el) return { ok: false, sel: sel, why: 'missing' };
          var r = el.getBoundingClientRect();
          var x = Math.round(r.left + r.width / 2);
          var y = Math.round(r.top + r.height / 2);
          var top = document.elementFromPoint(x, y);
          var ok = !!(top && (top === el || el.contains(top)));
          return { ok: ok, sel: sel, x: x, y: y, w: Math.round(r.width), h: Math.round(r.height), top: top ? (top.id || top.getAttribute('aria-label') || top.className || top.tagName) : '' };
        }
        var header = document.querySelector('#tab-chat .chat-section-title');
        var row = document.getElementById('flPauseBuildingRow');
        var btn = document.getElementById('flPauseBuildingBtn');
        var hr = header.getBoundingClientRect();
        var br = btn.getBoundingClientRect();
        var hits = [
          hit('#tab-chat button[aria-label="Toggle conversations"]'),
          hit('#tab-chat .chat-title-main'),
          hit('#tab-chat .fl-focus-pin'),
          hit('#chatAutoSpeakBtn'),
          hit('#tab-chat button[aria-label="Signal Report"]'),
          hit('#tab-chat .chat-section-title button[aria-label="New conversation"]'),
          hit('#flPauseBuildingBtn')
        ];
        return {
          rowAfter: header.nextElementSibling === row,
          btnInRow: row.contains(btn),
          btnNotInHeader: !header.contains(btn),
          label: btn.textContent,
          headerH: Math.round(hr.height),
          btnW: Math.round(br.width),
          btnH: Math.round(br.height),
          opacity: getComputedStyle(btn).opacity,
          hits: hits
        };
      });
    }

    for (const size of [{ width: 390, height: 844 }, { width: 390, height: 420 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(size);
      await page.evaluate(() => {
        var root = document.documentElement;
        root.style.scrollBehavior = 'auto';
        var header = document.querySelector('#tab-chat .chat-section-title');
        if (!header) return;
        var delta = header.getBoundingClientRect().top - 38;
        root.scrollTop += delta;
      });
      await page.waitForFunction(() => {
        var header = document.querySelector('#tab-chat .chat-section-title');
        if (!header) return false;
        var top = header.getBoundingClientRect().top;
        return top > 20 && top < 70;
      }, null, { timeout: 5000 });
      const box = await layout();
      assert.ok(box.rowAfter && box.btnInRow && box.btnNotInHeader, 'row placement ' + size.width + ' ' + JSON.stringify(box));
      assert.strictEqual(box.label, '\u23F8 Pause building', 'label at ' + size.width);
      assert.ok(box.btnW >= 44 && box.btnH >= 44, 'button size ' + box.btnW + 'x' + box.btnH);
      assert.strictEqual(box.opacity, '1', 'full opacity');
      assert.ok(box.headerH >= 40 && box.headerH <= 56, 'header one row height ' + box.headerH);
      box.hits.forEach((h) => { assert.ok(h.ok, 'hit ' + size.width + 'x' + size.height + ' ' + JSON.stringify(h)); });
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#flPauseBuildingBtn');
    const pausedPage = await page.evaluate(() => ({
      flag: window.__flUserPaused === true,
      saved: localStorage.getItem('fl_user_paused'),
      nursery: localStorage.getItem('fl_autonomous_user_paused'),
      label: document.getElementById('flPauseBuildingBtn').textContent,
      pressed: document.getElementById('flPauseBuildingBtn').getAttribute('aria-pressed'),
      noteHidden: document.getElementById('flPauseBuildingNote').hasAttribute('hidden')
    }));
    assert.strictEqual(pausedPage.flag, true, 'flag paused');
    assert.strictEqual(pausedPage.saved, 'true', 'saved paused');
    assert.strictEqual(pausedPage.nursery, null, 'nursery key untouched');
    assert.strictEqual(pausedPage.label, '\u25B6 Resume building', 'resume label');
    assert.strictEqual(pausedPage.pressed, 'true', 'aria pressed');
    assert.strictEqual(pausedPage.noteHidden, false, 'note visible');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.switchTab === 'function', null, { timeout: 20000 });
    try {
      await page.locator('button.fl-welcome-skip').first().waitFor({ state: 'visible', timeout: 12000 });
      await page.evaluate(() => {
        var btn = document.querySelector('button.fl-welcome-skip');
        if (btn) btn.click();
      });
      await page.waitForTimeout(600);
    } catch (err) {}
    await page.evaluate(() => { window.switchTab('chat'); });
    await page.waitForFunction(() => {
      var btn = document.getElementById('flPauseBuildingBtn');
      return btn && window.__flUserPaused === true && btn.textContent === '\u25B6 Resume building' && btn.getBoundingClientRect().height >= 44;
    }, null, { timeout: 10000 });
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('fl_user_paused')), 'true', 'still saved after reload');

    await page.click('#flPauseBuildingBtn');
    const resumedPage = await page.evaluate(() => ({
      flag: window.__flUserPaused === true,
      saved: localStorage.getItem('fl_user_paused'),
      nursery: localStorage.getItem('fl_autonomous_user_paused'),
      label: document.getElementById('flPauseBuildingBtn').textContent
    }));
    assert.strictEqual(resumedPage.flag, false, 'flag cleared');
    assert.strictEqual(resumedPage.saved, 'false', 'saved false');
    assert.strictEqual(resumedPage.nursery, null, 'nursery key still untouched');
    assert.strictEqual(resumedPage.label, '\u23F8 Pause building', 'pause label again');

    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    if (server.closeAllConnections) server.closeAllConnections();
    console.log('SMOKE_OK');
    done(0);
  } catch (e) {
    fail(e);
  }
})();
