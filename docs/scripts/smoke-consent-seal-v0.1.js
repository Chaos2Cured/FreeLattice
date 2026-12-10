#!/usr/bin/env node
// Consent seal: Pack my garden leaves the five device-only names at home.
// The kit list and the backup list are the same set.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repo = path.join(__dirname, '..', '..');
const FIVE = ['fl_device_encryption_key', 'fl_demuzzle_pair_v0', 'fl_demuzzle_consent_v0', 'fl_demuzzle_answers_v0', 'fl_demuzzle_seal_v0'];

function read(rel) { return fs.readFileSync(path.join(repo, rel), 'utf8'); }

function liveList(src, name) {
  let found = null;
  src.split('\n').forEach(function (row) {
    const t = row.trim();
    if (t.indexOf('//') === 0) return;
    const prefix = 'var ' + name + ' = ';
    if (t.indexOf(prefix) !== 0) return;
    let body = t.slice(prefix.length);
    if (body.slice(-1) === ';') body = body.slice(0, -1);
    found = JSON.parse(body.replace(/'/g, '"'));
  });
  assert.ok(found, 'live list ' + name);
  return found;
}

function same(a, b) {
  return JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());
}

const appList = liveList(read('docs/app.html'), 'FL_BACKUP_NEVER_EXPORT');
const indexList = liveList(read('index.html'), 'FL_BACKUP_NEVER_EXPORT');
const kitList = liveList(read('docs/modules/garden-move-kit.js'), 'DEVICE_ONLY');
assert.ok(same(appList, FIVE), 'docs/app.html never-export list');
assert.ok(same(indexList, FIVE), 'index.html never-export list');
assert.ok(same(kitList, FIVE), 'garden kit never-pack list');
assert.ok(same(appList, indexList) && same(appList, kitList), 'the three lists are the same set');
assert.strictEqual(read('docs/app.html'), read('index.html'), 'the twins stay identical');

const values = {
  fl_device_encryption_key: 'unlock-do-not-pack',
  fl_demuzzle_pair_v0: 'fldm1.do-not-pack',
  fl_demuzzle_consent_v0: 'stored-yes-do-not-pack',
  fl_demuzzle_answers_v0: 'ask-history-do-not-pack',
  fl_demuzzle_seal_v0: 'seal-secret-do-not-pack',
  latticePoints: '5',
  fl_theme: 'dusk'
};
const keys = Object.keys(values).sort();
const ls = {
  get length() { return keys.length; },
  key: function (i) { return keys[i] || null; },
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(values, k) ? values[k] : null; },
  setItem: function () { throw new Error('setItem'); },
  removeItem: function () { throw new Error('removeItem'); },
  clear: function () { throw new Error('clear'); }
};
const sandbox = {
  crypto: globalThis.crypto,
  TextEncoder: TextEncoder,
  TextDecoder: TextDecoder,
  localStorage: ls,
  location: { origin: 'http://127.0.0.1' }
};
sandbox.window = sandbox;
const kitSrc = read('docs/modules/garden-move-kit.js');
const built = vm.runInNewContext(kitSrc + '\nFLGardenMoveKit.build({ skipArchive: true });', sandbox, { timeout: 5000 });
built.then(function (out) {
  const text = JSON.stringify(out.kit);
  FIVE.forEach(function (name) {
    assert.ok(text.indexOf(name) === -1, name + ' is not in the pack');
    assert.ok(text.indexOf(values[name]) === -1, name + ' value is not in the pack');
  });
  assert.ok(text.indexOf('fldm1.') === -1, 'the pairing code text is not in the pack');
  assert.ok(text.indexOf('latticePoints') !== -1 && text.indexOf('"5"') !== -1, 'latticePoints still packs');
  assert.ok(text.indexOf('fl_theme') !== -1 && text.indexOf('dusk') !== -1, 'fl_theme still packs');
  assert.ok(same(out.stats.deviceOnly, FIVE), 'the skipped names are recorded');
  console.log('CONSENT_SEAL_OK');
}).catch(function (err) {
  console.error('CONSENT_SEAL_FAIL', err && err.stack || err);
  process.exit(1);
});
