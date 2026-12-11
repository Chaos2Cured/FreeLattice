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
  // Names, never values, may be listed under stayed_here ("What stays on this device"), as fl_device_encryption_key always was. Everything else must not hold them.
  const packed = JSON.stringify(Object.assign({}, out.kit, { stayed_here: null }));
  FIVE.forEach(function (name) {
    // before (e648d0f2): assert.ok(text.indexOf(name) === -1, name + ' is not in the pack');
    assert.ok(packed.indexOf(name) === -1, name + ' is not in the pack');
    assert.ok(text.indexOf(values[name]) === -1, name + ' value is not in the pack');
  });
  assert.ok(text.indexOf('fldm1.') === -1, 'the pairing code text is not in the pack');
  assert.ok(text.indexOf('latticePoints') !== -1 && text.indexOf('"5"') !== -1, 'latticePoints still packs');
  assert.ok(text.indexOf('fl_theme') !== -1 && text.indexOf('dusk') !== -1, 'fl_theme still packs');
  // before (e648d0f2): console.log('CONSENT_SEAL_OK');
  assert.ok(same(out.stats.deviceOnly, FIVE), 'the skipped names are recorded');
  // Hypha's walk of #397, M2: the device unlock key's VALUE is still hunted inside other records, even though its name stays home.
  const DEV = '0123456789abcdef'.repeat(4);
  const values2 = {
    fl_device_encryption_key: DEV,
    fl_demuzzle_pair_v0: 'fldm1.deadbeef.' + 'ab'.repeat(22),
    fl_theme: 'dusk',
    fl_clay_Mind: JSON.stringify({ clay: 'note: ' + DEV }),
    fl_notes: 'copy ' + DEV + ' here'
  };
  const keys2 = Object.keys(values2).sort();
  const ls2 = {
    get length() { return keys2.length; },
    key: function (i) { return keys2[i] || null; },
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(values2, k) ? values2[k] : null; },
    setItem: function () { throw new Error('setItem'); },
    removeItem: function () { throw new Error('removeItem'); },
    clear: function () { throw new Error('clear'); }
  };
  const sandbox2 = { crypto: globalThis.crypto, TextEncoder: TextEncoder, TextDecoder: TextDecoder, localStorage: ls2, location: { origin: 'http://127.0.0.1' } };
  sandbox2.window = sandbox2;
  return vm.runInNewContext(kitSrc + '\nFLGardenMoveKit.build({ skipArchive: true });', sandbox2, { timeout: 5000 }).then(function (out2) {
    const text2 = JSON.stringify(out2.kit);
    assert.ok(text2.indexOf(DEV) === -1, 'the device unlock key value is not in the pack, wherever it was copied');
    assert.ok(text2.indexOf('fldm1.') === -1, 'the pairing code text is not in the pack');
    assert.ok(out2.kit.stayed_here.clay_left_whole.indexOf('fl_clay_Mind') !== -1, 'a clay piece holding the unlock key value stays home whole');
    assert.ok(out2.kit.stayed_here.secret_values_hidden >= 1, 'the unlock key value is hidden where it was copied');
    assert.ok(out2.kit.stayed_here.secret_names.indexOf('fl_device_encryption_key') !== -1, 'the unlock key name is listed as staying here');
    assert.ok(same(out2.kit.stayed_here.device_only, ['fl_device_encryption_key', 'fl_demuzzle_pair_v0']), 'the device-only names that exist are listed, names only');
    assert.ok(text2.indexOf('fl_theme') !== -1 && text2.indexOf('dusk') !== -1, 'ordinary settings still pack');
    // The hunt is collected before the skip, in this order.
    const liveKit = kitSrc.split('\n').filter(function (l) { return l.trim().indexOf('//') !== 0; }).join('\n');
    const at = liveKit.indexOf('if (DEVICE_ONLY.indexOf(k) !== -1) {');
    assert.ok(at > 0 && liveKit.indexOf('secretValues.push(dv.trim())', at) > at && liveKit.indexOf('return;', liveKit.indexOf('secretValues.push(dv.trim())', at)) > 0, 'collect the value, then skip');
    console.log('CONSENT_SEAL_OK');
  });
}).catch(function (err) {
  console.error('CONSENT_SEAL_FAIL', err && err.stack || err);
  process.exit(1);
});
