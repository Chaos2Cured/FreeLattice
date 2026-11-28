'use strict';
// v-gc-desktop-catch-up-v0.1: GET-only list of minds already on this computer.
// Same doors as FlConnect.scanLocalDoors. The page cannot choose the host.
// No download, no pull, no import, no public host.

const http = require('http');
const https = require('https');

const LOCAL_SCAN_MS = 700;

function defaultLocalDoors() {
  const doors = [{ port: 11434, shape: 'tags' }];
  for (let p = 11435; p <= 11445; p++) doors.push({ port: p, shape: 'bridge' });
  [1234, 8080, 8000, 5001, 5000, 1337, 4891].forEach(function (port) {
    doors.push({ port: port, shape: 'v1' });
  });
  return doors;
}

function loopbackUrl(port, path) {
  port = parseInt(port, 10);
  if (!port || port < 1 || port > 65535) return '';
  if (!path || path.charAt(0) !== '/') path = '/' + (path || '');
  return 'http://127.0.0.1:' + port + path;
}

function namesFromTags(data) {
  const models = (data && data.models) ? data.models : [];
  const out = [];
  for (let i = 0; i < models.length; i++) {
    const m = models[i];
    let name = '';
    if (m && (m.name || m.model)) name = String(m.name || m.model);
    else if (typeof m === 'string') name = m;
    if (name && out.indexOf(name) < 0) out.push(name);
  }
  return out;
}

function namesFromV1(data) {
  const rows = (data && data.data) ? data.data : [];
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const id = rows[i] && (rows[i].id || rows[i].name) ? String(rows[i].id || rows[i].name) : '';
    if (id && out.indexOf(id) < 0) out.push(id);
  }
  return out;
}

function nodeGet(url, ms) {
  return new Promise(function (resolve, reject) {
    let u;
    try { u = new URL(url); } catch (e) { reject(e); return; }
    if (u.hostname !== '127.0.0.1') { reject(new Error('not local')); return; }
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request({
      hostname: '127.0.0.1',
      port: u.port,
      path: u.pathname + u.search,
      method: 'GET',
      timeout: ms
    }, function (res) {
      const chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () {
        let data = null;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (eP) {}
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          json: async function () { return data; }
        });
      });
    });
    req.on('error', reject);
    req.on('timeout', function () { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}

async function readJson(fetchImpl, url, ms) {
  const r = await fetchImpl(url, { method: 'GET' });
  if (!r) return { kind: 'miss' };
  if (!r.ok) return { kind: 'http', status: r.status };
  return { kind: 'ok', data: await r.json() };
}

async function scanOneDoor(door, fetchImpl, ms) {
  const port = parseInt(door && door.port, 10);
  const shape = door && door.shape;
  const label = 'on this computer, port ' + port;
  if (!port || !loopbackUrl(port, '/')) return null;
  try {
    if (shape === 'bridge') {
      const healthUrl = loopbackUrl(port, '/bridge/health');
      let health;
      try { health = await readJson(fetchImpl, healthUrl, ms); }
      catch (eHealth) { health = { kind: 'miss' }; }
      if (!(health && health.kind === 'ok' && health.data && health.data.bridge)) return null;
      let tags;
      try { tags = await readJson(fetchImpl, loopbackUrl(port, '/api/tags'), ms); }
      catch (eTags) { tags = { kind: 'miss' }; }
      const models = (tags && tags.kind === 'ok') ? namesFromTags(tags.data) : [];
      if (!models.length) return null;
      return { port: port, shape: shape, label: label, models: models, blocked: false };
    }
    const path = shape === 'v1' ? '/v1/models' : '/api/tags';
    let got;
    try { got = await readJson(fetchImpl, loopbackUrl(port, path), ms); }
    catch (eGet) { got = { kind: 'miss' }; }
    if (!(got && got.kind === 'ok')) return null;
    const found = shape === 'v1' ? namesFromV1(got.data) : namesFromTags(got.data);
    if (!found.length) return null;
    return { port: port, shape: shape, label: label, models: found, blocked: false };
  } catch (eDoor) {
    return null;
  }
}

async function scanLocalDoors(opts) {
  opts = opts || {};
  const fetchImpl = opts.fetch || function (url, options) {
    return nodeGet(url, (options && options.timeoutMs) || opts.timeoutMs || LOCAL_SCAN_MS);
  };
  const ms = opts.timeoutMs || LOCAL_SCAN_MS;
  const doors = opts.doors || defaultLocalDoors();
  const jobs = [];
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i];
    if (!door || String(door.host || '127.0.0.1') !== '127.0.0.1') continue;
    jobs.push(scanOneDoor(door, fetchImpl, ms));
  }
  const rows = await Promise.all(jobs);
  const groups = [];
  for (let j = 0; j < rows.length; j++) {
    if (rows[j] && rows[j].models && rows[j].models.length) groups.push(rows[j]);
  }
  return { groups: groups };
}

module.exports = {
  scanLocalDoors: scanLocalDoors,
  defaultLocalDoors: defaultLocalDoors,
  LOCAL_SCAN_MS: LOCAL_SCAN_MS
};
