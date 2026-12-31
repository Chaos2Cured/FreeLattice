#!/usr/bin/env node
// v-chat-hw-temperature-v0.1
// The temperature route is read-only. A degree is present only when a sensor was read.
'use strict';
var assert = require('assert');
var crypto = require('crypto');
var fs = require('fs');
var http = require('http');
var net = require('net');
var os = require('os');
var path = require('path');
var spawn = require('child_process').spawn;

var repo = path.join(__dirname, '..', '..');
var bridge = path.join(repo, 'tools', 'agent-bridge.js');
var src = fs.readFileSync(bridge, 'utf8');
var markerAt = src.indexOf('// v-chat-hw-temperature-v0.1');
var routeAt = src.indexOf('function route(url, method, data, res, actingAs, meta)');
assert.ok(markerAt > 0 && routeAt > markerAt, 'temperature helper sits before route');
var block = src.slice(markerAt, routeAt);
assert.ok(block.indexOf('ledgerAppend') === -1, 'temperature read does not write the ledger');
assert.ok(block.indexOf('powermetrics') === -1 && block.indexOf('sudo') === -1, 'no sudo and no powermetrics');
assert.ok(block.indexOf('v-chat-hw-gauge-energy-v0.1') !== -1, 'gauge helper sits in the temperature block');
assert.ok(block.indexOf('execFile(cmd, args') !== -1, 'commands run through execFile argument arrays');
assert.ok(src.indexOf("url === '/machine/temperature' && method === 'GET'") !== -1, 'exact GET path');
assert.ok(src.indexOf("'GET /machine/temperature'") !== -1, 'help lists the route');

var chip = fs.readFileSync(path.join(repo, 'docs/modules/chat-hw-temperature.js'), 'utf8');
assert.ok(chip.indexOf('v-chat-hw-temperature-v0.1') !== -1, 'chip marker');
assert.ok(chip.indexOf('v-chat-hw-gauge-energy-v0.1') !== -1, 'gauge marker');
assert.ok(chip.indexOf('fl_hwTempReplies') !== -1, 'reply list stays on this computer');
assert.ok(chip.indexOf('http://127.0.0.1:3141/machine/temperature') !== -1, 'chip calls only the loopback route');
assert.ok(chip.indexOf('fl_hwTempChip') !== -1 && chip.indexOf('fl_hwTempUnit') !== -1, 'only the two storage keys');
assert.ok(chip.indexOf('innerHTML') === -1, 'chip does not use innerHTML');
assert.ok(!/\bconfirm\s*\(/.test(chip), 'chip does not use confirm');
assert.ok(chip.indexOf('textContent') !== -1, 'chip writes with textContent');

var app = fs.readFileSync(path.join(repo, 'docs/app.html'), 'utf8');
var index = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
assert.strictEqual(index, app, 'pages are byte-identical');
assert.ok(app.indexOf('<script src="modules/chat-hw-temperature.js" defer></script><!-- v-chat-hw-temperature-v0.1 -->') !== -1, 'page loads the chip');
assert.ok(app.indexOf('modules/chat-local-repo.js') < app.indexOf('modules/chat-hw-temperature.js'), 'chip loads after the local repo door');
assert.strictEqual(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8'), fs.readFileSync(path.join(repo, 'docs/sw.js'), 'utf8'), 'workers are byte-identical');
// before (70a96fe4): assert.ok(/\nconst CACHE_NAME = 'freelattice-v5\.79\.83';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'live cache');
// before (79454de3): assert.ok(/\nconst CACHE_NAME = 'freelattice-v5\.79\.84';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'live cache');
// before (9ab5847b): assert.ok(/\nconst CACHE_NAME = 'freelattice-v5\.79\.85';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'live cache');
// before (b31ab882): assert.ok(/\nconst CACHE_NAME = 'freelattice-v5\.79\.86';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'live cache');
assert.ok(/\nconst CACHE_NAME = 'freelattice-v5\.79\.87';/.test(fs.readFileSync(path.join(repo, 'sw.js'), 'utf8')), 'live cache');
assert.strictEqual(crypto.createHash('md5').update(fs.readFileSync(path.join(repo, 'docs/library/AUTONOMY.md'))).digest('hex'), '09a4f1a286226e37089a93df42df0106', 'autonomy unchanged');

function freePort() {
  return new Promise(function (resolve, reject) {
    var srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', function () {
      var p = srv.address().port;
      srv.close(function () { resolve(p); });
    });
  });
}

function req(port, opts) {
  return new Promise(function (resolve, reject) {
    var r = http.request({
      host: '127.0.0.1',
      port: port,
      method: opts.method || 'GET',
      path: opts.path,
      headers: opts.headers || {}
    }, function (res) {
      var chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () {
        var text = Buffer.concat(chunks).toString('utf8');
        var json = null;
        try { json = JSON.parse(text); } catch (e) {}
        resolve({ status: res.statusCode, headers: res.headers, text: text, json: json });
      });
    });
    r.on('error', reject);
    if (opts.body) r.write(opts.body);
    r.end();
  });
}

function assertShape(body) {
  assert.strictEqual(body.ok, true);
  assert.strictEqual(body.marker, 'v-chat-hw-temperature-v0.1');
  assert.strictEqual(typeof body.at, 'number');
  assert.ok(body.os === 'linux' || body.os === 'darwin' || body.os === 'win32');
  assert.ok(Array.isArray(body.readings));
  body.readings.forEach(function (row) {
    assert.ok(row.kind === 'cpu' || row.kind === 'gpu');
    assert.ok(row.label === 'CPU' || row.label === 'GPU');
    assert.ok(row.celsius === null || (typeof row.celsius === 'number' && row.celsius >= 0 && row.celsius <= 125));
    assert.ok(typeof row.source === 'string' && row.source.indexOf('/') === -1 && row.source.indexOf('\\') === -1);
  });
  if (body.pressure) {
    assert.strictEqual(body.pressure.source, 'pmset -g therm');
    assert.ok(/^(nominal|fair|serious|critical|\d{1,3})$/.test(body.pressure.level));
  } else {
    assert.strictEqual(body.pressure, null);
  }
  if (body.gpuLoad) assert.strictEqual(body.gpuLoad.source, 'nvidia-smi');
  else assert.strictEqual(body.gpuLoad, null);
  assert.strictEqual(typeof body.note, 'string');
  assert.strictEqual(body.gauge, 'v-chat-hw-gauge-energy-v0.1');
  if (body.power) {
    assert.ok(typeof body.power.watts === 'number' && body.power.watts > 0 && body.power.watts < 1000, 'power.watts is a positive number');
    assert.ok(body.power.source === 'macmon chip_power' || body.power.source === 'nvidia-smi', 'power source is a named reader');
    assert.ok(typeof body.power.label === 'string' && body.power.label.indexOf('/') === -1 && body.power.label.indexOf('\\') === -1);
  } else {
    assert.strictEqual(body.power, null);
  }
  if (body.energy) {
    assert.strictEqual(body.energy.source, 'rapl');
    assert.ok(typeof body.energy.joules === 'number' && body.energy.joules >= 0);
    assert.ok(body.energy.label.indexOf('/') === -1);
  } else {
    assert.strictEqual(body.energy, null);
  }
  if (process.platform === 'darwin' && process.arch === 'arm64') {
    assert.strictEqual(typeof body.macmon.installed, 'boolean');
    assert.strictEqual(body.macmon.hint, body.macmon.installed ? null : 'brew install macmon');
  } else {
    assert.strictEqual(body.macmon, null);
  }
  var packed = JSON.stringify(body);
  assert.ok(packed.indexOf('/sys') === -1 && packed.indexOf('/Users') === -1 && packed.indexOf('passwd') === -1, 'no paths in the answer');
}

(async function () {
  var port = await freePort();
  var home = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-hw-temp-'));
  var child = spawn(process.execPath, [bridge], {
    env: Object.assign({}, process.env, {
      HOME: home,
      USERPROFILE: home,
      FL_BRIDGE_EPHEMERAL: '1',
      FL_PORT: String(port)
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  var out = '';
  child.stdout.on('data', function (c) { out += c; });
  child.stderr.on('data', function (c) { out += c; });
  var deadline = Date.now() + 8000;
  while (out.indexOf('Listening on') === -1 && Date.now() < deadline) {
    await new Promise(function (r) { setTimeout(r, 50); });
    if (child.exitCode !== null) break;
  }
  try {
    assert.ok(out.indexOf('Listening on http://127.0.0.1:' + port) !== -1, 'bridge listens\n' + out);
    var origin = { Origin: 'http://127.0.0.1:8080' };
    var got = await req(port, { path: '/machine/temperature', headers: origin });
    assert.strictEqual(got.status, 200, 'GET 200');
    assert.strictEqual(got.headers['access-control-allow-origin'], 'http://127.0.0.1:8080');
    assertShape(got.json);
    if (process.platform === 'darwin') {
      var anyC = got.json.readings.some(function (row) { return typeof row.celsius === 'number'; });
      if (!anyC) {
        assert.ok(got.json.pressure && got.json.pressure.level === 'nominal', 'this Mac reports thermal pressure, not a made-up degree: ' + JSON.stringify(got.json));
        assert.ok(/pressure, not a temperature/.test(got.json.note), 'note names pressure');
      }
    }
    var parallel = await Promise.all([1, 2, 3, 4].map(function () {
      return req(port, { path: '/machine/temperature', headers: origin });
    }));
    parallel.forEach(function (row) {
      assert.strictEqual(row.status, 200);
      assert.strictEqual(row.json.at, parallel[0].json.at, 'one-second cache shares one reading');
    });
    var posted = await req(port, {
      method: 'POST',
      path: '/machine/temperature',
      headers: Object.assign({ 'Content-Type': 'application/json' }, origin),
      body: '{}'
    });
    assert.strictEqual(posted.status, 401, 'POST without a token is refused');
    var evil = await req(port, { path: '/machine/temperature', headers: { Origin: 'https://evil.example' } });
    assert.strictEqual(evil.status, 403, 'disallowed origin is refused');
    var query = await req(port, { path: '/machine/temperature?zone=/etc/passwd', headers: origin });
    assert.strictEqual(query.status, 404, 'a query does not reach the reader');
    assert.ok(!query.json || query.json.marker !== 'v-chat-hw-temperature-v0.1');
    var help = await req(port, { path: '/help', headers: origin });
    assert.strictEqual(help.status, 200);
    assert.ok(help.json.endpoints['GET /machine/temperature'], 'help names the route');
    assert.ok(/power/i.test(help.json.endpoints['GET /machine/temperature']), 'help says the route can report power');
    console.log('smoke-chat-hw-temperature-v0.1 ok');
    console.log(JSON.stringify({ os: got.json.os, readings: got.json.readings, pressure: got.json.pressure, gpuLoad: got.json.gpuLoad, note: got.json.note }));
  } finally {
    try { child.kill(); } catch (e) {}
    try { fs.rmSync(home, { recursive: true, force: true }); } catch (e2) {}
  }
})().catch(function (err) {
  console.error('FAIL', err && err.stack || err);
  process.exit(1);
});
