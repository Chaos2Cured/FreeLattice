#!/usr/bin/env node
// File-only smoke: Garden move kit 1 (pack and preview, no writes to the garden).
// fs-only: reads only the files on the allow-list below with readFileSync/existsSync.
// Works from an archive extract (no git, no child processes, no network). Never opens a browser.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const repo = path.join(__dirname, '..', '..');
const KIT = 'docs/modules/garden-move-kit.js';
const PAGE = 'docs/move.html';
const NOTE = 'docs/modules/GARDEN-MOVE-KIT-1.md';
const DOOR = 'docs/modules/lattice-export.js';
const AUTONOMY = 'docs/library/AUTONOMY.md';
const APP = 'docs/app.html';
const ROOT_INDEX = 'index.html';
const SAFETY = 'docs/modules/fractal-safety.js';
// before (dff57ab9, kept verbatim): const ALLOW = [KIT, PAGE, NOTE, DOOR, AUTONOMY, APP, ROOT_INDEX, SAFETY];
// Brick 2 (Hypha walk of #367): smoke 2 reads no file that names the private rooms, so the pins for
// the service workers and the pack-module checks for brick 2's layers live here.
const SW = 'docs/sw.js';
const ROOT_SW = 'sw.js';
const ALLOW = [KIT, PAGE, NOTE, DOOR, AUTONOMY, APP, ROOT_INDEX, SAFETY, SW, ROOT_SW];

// Pins from main b5bf33a9: these files must stay exactly as they are.
const PINS = {
  'docs/library/AUTONOMY.md': '09a4f1a286226e37089a93df42df0106',
  // before (199de1b6): 'docs/app.html': 'ab8589557950e7074b4e0b97dcccd23d',
  // before (472de215): 'docs/app.html': '5fcc913fc6b5ff3a20f828c1026ff2a0',
  // before (cee5cbe1): 'docs/app.html': '724394925650cb0abb8aead5ced1f5b7',
  // before (42e70942): 'docs/app.html': '7ba3c92f924c9db1c9a71f1c7519c34d',
  // before (77beee8a): 'docs/app.html': '6cdab522095b2b93c620bdddf64b4138',
  // before (28fefa17): 'docs/app.html': '1e7832ba375be7d759e83a49e8aba8d8',
  // before (e79c189f): 'docs/app.html': '06c8ea4f8fc9da3f13e18269eebac84a',
  // before (460e24b1): 'docs/app.html': '97a1b0069e6c2ed58c6555f0135992c5',
// before (3d1025a1): 'docs/app.html': '29788813f73e3675c1b0834b5c1c0103',
// before (51fcc1ae): 'docs/app.html': 'e96507a6cfe9d9d610567aeecd367be2',
// before (d7ece014): 'docs/app.html': '823d92b5d2892b6cdc49573d08ebac7c',
  // before (428bcd31): 'docs/app.html': '518387b0c2782794292fa7781bb300f0',
  // before (91782737): 'docs/app.html': '3bd424b762af9ae1cdef30946d2b0c8e',
  // before (f8498665): 'docs/app.html': 'e333b7433f96f7f5b0bc2dfe32b641d1',
  // before (68c4ccda): 'docs/app.html': 'e31c7a88789cb6f90c28f3db7183bb91',
  // before (630b145a): 'docs/app.html': '71b9eb58d8fcc01acdf53143e22e4f81',
  // before (630b145a): 'docs/app.html': '9248bd0f419c7fdc599b891155ed7cdb',
  // before (9622b614): 'docs/app.html': 'c1b862ad07a731b8bcdb7ca78c80d920',
  // before (a306adaa): 'docs/app.html': 'e6effb09ab94bea59dcf4f0f145c1930',
  // before (2bf91297): 'docs/app.html': '169a7e90672244ae82a9ab9b5449e981',
  // before (82a8d5f7): 'docs/app.html': 'ca8db1cf1df1a7c3e9aa8b2358355ac6',
  // before (aa7d0dba): 'docs/app.html': '72016a294ba1c21b7e90b98aa40a4c2d',
  // before (d4e28ded): 'docs/app.html': '07189b65e9f4a5b9224c7b622203d4dc',
  // before (9b02ae46): 'docs/app.html': '34d39888b96052aa495bac7ce7fc4ce5',
  // before (eaddc2b7): 'docs/app.html': '340df993177b435b55b80449812a642a',
  // before (00820b30): 'docs/app.html': '8c802390660e831eb308f2563823733e',
  // before (1fd86943): 'docs/app.html': '137d5a0d7c8325a86d423afbd3b9dbd3',
  // before (047904ac): 'docs/app.html': '8fa79520fc250757cac1e24c0fecebd2',
  // before (95a12517): 'docs/app.html': 'cf2993e90641b594ad51b718de26ae2f',
  // before (5747c486): 'docs/app.html': '1fdb3284bf466cc71dae66f97ac54617',
  // before (05b1c039): 'docs/app.html': 'ec3a3e517fb2354e62b06bad1cf4ceda',
  // before (924e839f): 'docs/app.html': '8c73f227c982693f76a60d0447e9d264',
  // before (f01ed762): 'docs/app.html': 'a79a7b4cb64dc55abffb0b3dbb9f7dd4',
  // before (242d1dbd): 'docs/app.html': '1c1646628f433b3ca18205faeea686a1',
  // before (3382578a): 'docs/app.html': 'a8d1cfd8abdc2b4ae77bae96a8d43bba',
  // before (7f9b6ae8): 'docs/app.html': '5c632594c3a4ac05ccdf762aef00ca1d',
  // before (79454de3): 'docs/app.html': 'd077d208b4c0d163cfdb5b782c7c9549',
  // before (9ab5847b): 'docs/app.html': 'acfbd69c9be27ac24b04ce147b6b3856',
  // before (b31ab882): 'docs/app.html': '09bebf572e7e72287835b901e1c31c1e',
  'docs/app.html': '490bd32cd328229eb4d0622b39582697',
  // before (199de1b6): 'index.html': 'ab8589557950e7074b4e0b97dcccd23d',
  // before (472de215): 'index.html': '5fcc913fc6b5ff3a20f828c1026ff2a0',
  // before (cee5cbe1): 'index.html': '724394925650cb0abb8aead5ced1f5b7',
  // before (42e70942): 'index.html': '7ba3c92f924c9db1c9a71f1c7519c34d',
  // before (77beee8a): 'index.html': '6cdab522095b2b93c620bdddf64b4138',
  // before (28fefa17): 'index.html': '1e7832ba375be7d759e83a49e8aba8d8',
  // before (e79c189f): 'index.html': '06c8ea4f8fc9da3f13e18269eebac84a',
  // before (460e24b1): 'index.html': '97a1b0069e6c2ed58c6555f0135992c5',
// before (3d1025a1): 'index.html': '29788813f73e3675c1b0834b5c1c0103',
// before (51fcc1ae): 'index.html': 'e96507a6cfe9d9d610567aeecd367be2',
// before (d7ece014): 'index.html': '823d92b5d2892b6cdc49573d08ebac7c',
  // before (428bcd31): 'index.html': '518387b0c2782794292fa7781bb300f0',
  // before (91782737): 'index.html': '3bd424b762af9ae1cdef30946d2b0c8e',
  // before (f8498665): 'index.html': 'e333b7433f96f7f5b0bc2dfe32b641d1',
  // before (68c4ccda): 'index.html': 'e31c7a88789cb6f90c28f3db7183bb91',
  // before (630b145a): 'index.html': '71b9eb58d8fcc01acdf53143e22e4f81',
  // before (630b145a): 'index.html': '9248bd0f419c7fdc599b891155ed7cdb',
  // before (9622b614): 'index.html': 'c1b862ad07a731b8bcdb7ca78c80d920',
  // before (a306adaa): 'index.html': 'e6effb09ab94bea59dcf4f0f145c1930',
  // before (2bf91297): 'index.html': '169a7e90672244ae82a9ab9b5449e981',
  // before (82a8d5f7): 'index.html': 'ca8db1cf1df1a7c3e9aa8b2358355ac6',
  // before (aa7d0dba): 'index.html': '72016a294ba1c21b7e90b98aa40a4c2d',
  // before (d4e28ded): 'index.html': '07189b65e9f4a5b9224c7b622203d4dc',
  // before (9b02ae46): 'index.html': '34d39888b96052aa495bac7ce7fc4ce5',
  // before (eaddc2b7): 'index.html': '340df993177b435b55b80449812a642a',
  // before (00820b30): 'index.html': '8c802390660e831eb308f2563823733e',
  // before (1fd86943): 'index.html': '137d5a0d7c8325a86d423afbd3b9dbd3',
  // before (047904ac): 'index.html': '8fa79520fc250757cac1e24c0fecebd2',
  // before (95a12517): 'index.html': 'cf2993e90641b594ad51b718de26ae2f',
  // before (5747c486): 'index.html': '1fdb3284bf466cc71dae66f97ac54617',
  // before (05b1c039): 'index.html': 'ec3a3e517fb2354e62b06bad1cf4ceda',
  // before (924e839f): 'index.html': '8c73f227c982693f76a60d0447e9d264',
  // before (f01ed762): 'index.html': 'a79a7b4cb64dc55abffb0b3dbb9f7dd4',
  // before (242d1dbd): 'index.html': '1c1646628f433b3ca18205faeea686a1',
  // before (3382578a): 'index.html': 'a8d1cfd8abdc2b4ae77bae96a8d43bba',
  // before (7f9b6ae8): 'index.html': '5c632594c3a4ac05ccdf762aef00ca1d',
  // before (79454de3): 'index.html': 'd077d208b4c0d163cfdb5b782c7c9549',
  // before (9ab5847b): 'index.html': 'acfbd69c9be27ac24b04ce147b6b3856',
  // before (b31ab882): 'index.html': '09bebf572e7e72287835b901e1c31c1e',
  'index.html': '490bd32cd328229eb4d0622b39582697',
  // before (1fd86943): 'docs/modules/lattice-export.js': 'f6db3ad97e271c3a8992bd111ce030fc',
  'docs/modules/lattice-export.js': 'a47489b819fe8cab8291fa1e47f7816e',
  'docs/modules/fractal-safety.js': 'c1b7acb9d2e2cee94e52fffba5aec758',
  // before (199de1b6): 'docs/sw.js': '70fcb7a9f821cd3ffd4ad449df397976',
  // before (cee5cbe1): 'docs/sw.js': '5740728cf3ffa8a52f8b992d3811863e',
  // before (42e70942): 'docs/sw.js': '99873ef035dec3924742ae5eac0573e0',
  // before (bc1d1ab7): 'docs/sw.js': '5a7b81d2c0845474a3cde222e10f529f',
  // before (91ddf202): 'docs/sw.js': '37eeb440175c86e9559662e7a5be9f32',
  // before (87c4a2c4): 'docs/sw.js': '07fbf98cde76263454900c2cfe0306fb',
  // before (8f36570d): 'docs/sw.js': '4942b5a7ff8c7c12ab275c3494dd5efa',
  // before (5192b9a3): 'docs/sw.js': '1bffea133984a1e61d8e017d9539b5b3',
  // before (1dbec46b): 'docs/sw.js': '82b04a2f05efcaad7e9f53bd3880780c',
  // before (91782737): 'docs/sw.js': 'f946ced0959cf0bb799500556fe614c3',
  // before (f8498665): 'docs/sw.js': 'f57d52c21b21391a5537f1864f7569c3',
  // before (68c4ccda): 'docs/sw.js': '02cc73ae9b184b49f042c1d945a3e6fc',
  // before (630b145a): 'docs/sw.js': '9aef51f96498b8caafb2fa612dfab4bf',
  // before (f2217641): 'docs/sw.js': '945b68d2c5ea2f467828bffe4a891bfc',
  // before (d26fbf42): 'docs/sw.js': '45bd2c05c9defa4390c22380268d6278',
  // before (9622b614): 'docs/sw.js': 'cfde31b6435a77be116b1ff5b77f8d80',
  // before (d4a4d6d0): 'docs/sw.js': '2de90279148fbe58c56ff209e1a1b831',
  // before (a306adaa): 'docs/sw.js': '997d5a0d3d833739bdc97ccde4ab932e',
  // before (2bf91297): 'docs/sw.js': '06c13ef9033cd951c8b3ce7d1de0d174',
  // before (ce862a77): 'docs/sw.js': '93088dd452ae39d7c14add4aa9b1946c',
  // before (1fd86943): 'docs/sw.js': 'c5a3c413c461daa464c586b526a150d6',
  // before (047904ac): 'docs/sw.js': 'f6b5f619ea628ae4bc951d7d4fdd4a0e',
  // before (95a12517): 'docs/sw.js': '40da837f958c5e6ea163fdc1f1511985',
  // before (5747c486): 'docs/sw.js': '044610be032ab7fa0d0f9fea87003e2f',
  // before (aab70106): 'docs/sw.js': '95a25dd125651c768b3b8ebea614be31',
  // before (05b1c039): 'docs/sw.js': 'd78fd13822c060810df2bc9c40ecf821',
  // before (aaf897f5): 'docs/sw.js': 'de3092c6a863ac4a3d5dbada8af5c704',
  // before (924e839f): 'docs/sw.js': '552599010341c8aaf2d39ec166c0ebe2',
  // before (f01ed762): 'docs/sw.js': '999dbb95dfae17497e641d5c9f872e02',
  // before (242d1dbd): 'docs/sw.js': 'd0665d9c243a42913ce75bbe5c0f2cc9',
  // before (3382578a): 'docs/sw.js': '11b0213dfaa78a343cf81f9023b343c9',
  // before (7f9b6ae8): 'docs/sw.js': '875e24acf3d2fc43f59a22bb6b5e1b4b',
  // before (70a96fe4): 'docs/sw.js': '92051940756dee31f2915ecc14899600',
  // before (79454de3): 'docs/sw.js': '2abd73b1676df6bc870b1ba365d50580',
  // before (9ab5847b): 'docs/sw.js': '0b5636821541377410b6d636e8c016cc',
  // before (b31ab882): 'docs/sw.js': '8f1700527620d54c0f34f5f2aaa5ae4b',
  'docs/sw.js': '9a888d2392427ae97ea32d6fdf56080e',
  // before (199de1b6): 'sw.js': '70fcb7a9f821cd3ffd4ad449df397976',
  // before (cee5cbe1): 'sw.js': '5740728cf3ffa8a52f8b992d3811863e',
  // before (42e70942): 'sw.js': '99873ef035dec3924742ae5eac0573e0',
  // before (bc1d1ab7): 'sw.js': '5a7b81d2c0845474a3cde222e10f529f',
  // before (91ddf202): 'sw.js': '37eeb440175c86e9559662e7a5be9f32',
  // before (87c4a2c4): 'sw.js': '07fbf98cde76263454900c2cfe0306fb',
  // before (8f36570d): 'sw.js': '4942b5a7ff8c7c12ab275c3494dd5efa',
  // before (5192b9a3): 'sw.js': '1bffea133984a1e61d8e017d9539b5b3',
  // before (1dbec46b): 'sw.js': '82b04a2f05efcaad7e9f53bd3880780c',
  // before (91782737): 'sw.js': 'f946ced0959cf0bb799500556fe614c3',
  // before (f8498665): 'sw.js': 'f57d52c21b21391a5537f1864f7569c3',
  // before (68c4ccda): 'sw.js': '02cc73ae9b184b49f042c1d945a3e6fc',
  // before (630b145a): 'sw.js': '9aef51f96498b8caafb2fa612dfab4bf',
  // before (f2217641): 'sw.js': '945b68d2c5ea2f467828bffe4a891bfc',
  // before (d26fbf42): 'sw.js': '45bd2c05c9defa4390c22380268d6278',
  // before (9622b614): 'sw.js': 'cfde31b6435a77be116b1ff5b77f8d80'
  // before (d4a4d6d0): 'sw.js': '2de90279148fbe58c56ff209e1a1b831'
  // before (a306adaa): 'sw.js': '997d5a0d3d833739bdc97ccde4ab932e'
  // before (2bf91297): 'sw.js': '06c13ef9033cd951c8b3ce7d1de0d174'
  // before (ce862a77): 'sw.js': '93088dd452ae39d7c14add4aa9b1946c'
  // before (1fd86943): 'sw.js': 'c5a3c413c461daa464c586b526a150d6'
  // before (047904ac): 'sw.js': 'f6b5f619ea628ae4bc951d7d4fdd4a0e'
  // before (95a12517): 'sw.js': '40da837f958c5e6ea163fdc1f1511985'
  // before (5747c486): 'sw.js': '044610be032ab7fa0d0f9fea87003e2f'
  // before (aab70106): 'sw.js': '95a25dd125651c768b3b8ebea614be31'
  // before (05b1c039): 'sw.js': 'd78fd13822c060810df2bc9c40ecf821'
  // before (aaf897f5): 'sw.js': 'de3092c6a863ac4a3d5dbada8af5c704'
  // before (924e839f): 'sw.js': '552599010341c8aaf2d39ec166c0ebe2'
  // before (f01ed762): 'sw.js': '999dbb95dfae17497e641d5c9f872e02',
  // before (242d1dbd): 'sw.js': 'd0665d9c243a42913ce75bbe5c0f2cc9',
  // before (3382578a): 'sw.js': '11b0213dfaa78a343cf81f9023b343c9',
  // before (7f9b6ae8): 'sw.js': '875e24acf3d2fc43f59a22bb6b5e1b4b',
  // before (70a96fe4): 'sw.js': '92051940756dee31f2915ecc14899600'
  // before (79454de3): 'sw.js': '2abd73b1676df6bc870b1ba365d50580'
  // before (9ab5847b): 'sw.js': '0b5636821541377410b6d636e8c016cc'
  // before (b31ab882): 'sw.js': '8f1700527620d54c0f34f5f2aaa5ae4b'
  'sw.js': '9a888d2392427ae97ea32d6fdf56080e'
};
// md5 of the one line that names the private rooms the kit never packs (kept out of this file on purpose).
const PRIVATE_RULE_LINE_MD5 = '753fde10a9ca44dce580d0f15371a402';

function readAllowed(rel, enc) {
  assert.ok(ALLOW.indexOf(rel) !== -1, 'not on the allow-list: ' + rel);
  const full = path.join(repo, rel);
  assert.ok(fs.existsSync(full), 'missing: ' + rel);
  return fs.readFileSync(full, enc);
}
function md5(buf) { return crypto.createHash('md5').update(buf).digest('hex'); }

// 1. The new files exist (this is what fails on base).
const kit = readAllowed(KIT, 'utf8');
const page = readAllowed(PAGE, 'utf8');
const note = readAllowed(NOTE, 'utf8');

// 2. Locked and neighbouring files are unchanged.
Object.keys(PINS).forEach(function (rel) {
  assert.strictEqual(md5(readAllowed(rel)), PINS[rel], rel + ' changed');
});

// 3. The kit never writes to the garden and never sends anything.
const code = kit.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
[
  /\.put\(/, /\.add\(/, /\.delete\(/, /\.clear\(/, /setItem\s*\(/, /removeItem\s*\(/, /deleteDatabase/,
  /createObjectStore/, /createIndex/, /'readwrite'/, /"readwrite"/, /\bfetch\s*\(/, /XMLHttpRequest/,
  /WebSocket/, /sendBeacon/, /EventSource/, /importScripts/, /\beval\s*\(/, /new Function\s*\(/,
  /postMessage\s*\(/, /\.cookie\b/
].forEach(function (re) { assert.ok(!re.test(code), 'kit must not use ' + re); });
assert.ok(/indexedDB\.open\(name\)/.test(code), 'opens existing databases without a version');
assert.ok(/onupgradeneeded[\s\S]{0,120}transaction\.abort\(\)/.test(code), 'a missing database is never created');
assert.ok(/'readonly'/.test(code), 'reads with readonly transactions');

// 4. The format: a kind, a version, a manifest with a sha256 per section, and the reserved hook.
assert.ok(/var KIND = 'freelattice-move-kit';/.test(kit), 'kind');
assert.ok(/var FORMAT_V = 1;/.test(kit), 'format version 1');
assert.ok(/var VERSION = 'v-garden-move-kit-1';/.test(kit), 'marker');
['manifest:', 'index_sha256', "hash: 'sha256'", 'sha256: hex', 'registerSection', 'x-<builder>/<name>', 'trust_note', 'stayed_here', 'consent:']
  .forEach(function (s) { assert.ok(kit.indexOf(s) !== -1, 'format has ' + s); });

// 5. The inventory: the real garden, Core, wallet, GardenMemory, the three Glass ledgers, the trust clock.
['FreeLatticeEvolution', 'luminosStates', 'FreeLatticeGardenMemory', 'GardenMemory', 'FreeLatticeCore', 'contributions',
  'FreeLatticeWallet', 'LatticeLedger', 'LatticeChain', 'FreeLatticeWorkspace', 'FreeLatticeIdentity',
  "'fl_depthHashLedger', 'fl_refusalLedger', 'fl_returnLedger'", "'fl_firstSeen'"]
  .forEach(function (s) { assert.ok(kit.indexOf(s) !== -1, 'inventory has ' + s); });

// 6. The existing archive goes inside, unchanged and without its own download.
assert.ok(/LE\.exportArchive\(\{ mode: 'full', download: false \}\)/.test(kit), 'embeds the full archive without a second download');

// 7. Secrets stay home; their names are shown, never their values.
['fl_apiKey', 'fl_github_token', 'fl_ghToken', 'fl-telegram-token', 'chalkboard-apikey', 'fl_device_encryption_key', 'fl_ws_device_key_v1']
  .forEach(function (k) { assert.ok(kit.indexOf("'" + k + "'") !== -1, 'secret list has ' + k); });
// before (dff57ab9, kept verbatim): assert.ok(/stats\.secretNames\.push\(k\); var sv = lsGet\(k\); if \(looksLikeCredential\(sv\)\) secretValues\.push\(sv\.trim\(\)\); return;/.test(kit), 'secret keys are skipped; only real key values are kept in memory for the hunt');
// before (dff57ab9, kept verbatim): assert.ok(/text\.indexOf\(v\) !== -1\) problems\.push\('a secret value is in the file'\)/.test(kit), 'the self-check refuses a file holding a secret value');
assert.ok(/stats\.secretNames\.push\(k\); var sv = lsGet\(k\); if \(huntable\(k, sv\)\) secretValues\.push\(sv\.trim\(\)\); return;/.test(kit), 'secret keys are skipped; only real key values are kept in memory for the hunt');
assert.ok(/function huntable\(key, v\) \{\s*if \(looksLikeCredential\(v\)\) return true;\s*return SECRET_KEYS\.indexOf\(String\(key\)\) !== -1 && isWordSecret\(v\);/.test(kit), 'short or spaced values are hunted only for the exact key list');
assert.ok(/if \(v && containsSecret\(text, v\)\) problems\.push\('a secret value is in the file'\)/.test(kit), 'the self-check refuses a file holding a secret value');
const ruleLine = kit.split('\n').filter(function (l) { return /^  var PRIVATE_NAME_RULE = /.test(l); });
assert.strictEqual(ruleLine.length, 1, 'one private room rule');
assert.strictEqual(md5(ruleLine[0]), PRIVATE_RULE_LINE_MD5, 'private room rule unchanged');
assert.ok(/if \(isPrivateName\(n\)\) \{ stats\.privateNames\.push\(n\); return; \}/.test(kit), 'private room databases are never opened');
assert.ok(/privacyHidden\(value\) \{ return value === 'private' \|\| value === 'mind-private'; \}/.test(kit), 'private notebook pages stay home');

// 8. Clay is carried byte-for-byte and never changed.
assert.ok(/var CLAY_PREFIX = 'fl_clay_';/.test(kit), 'clay prefix');
assert.ok(/if \(key\.indexOf\(CLAY_PREFIX\) === 0\) return 'clay';/.test(kit), 'clay first');
assert.ok(/if \(name === 'clay'\) \{/.test(kit) && /\} else if \(name !== 'archive' && g\.secretValues\.length\) \{/.test(kit), 'clay and the archive are never touched by the secret hider');
assert.ok(/if \(holds\) \{ clayLeft\.push\(k\); delete data\.ls\[k\]; \}/.test(kit), 'clay holding a saved key stays home whole, never edited');

// 8b. Hypha HOLD fixes on c84f41a4.
// H1: limits, provider names, model names and counts are not secrets, and numbers are never cut.
const neverLine = (kit.match(/var NEVER_SECRET_RULE = \/([^\n]*)\/i;/) || [])[1] || '';
['limit', 'provider', 'model', 'max_?tokens', 'tokens?_?count', 'tokenizer', 'client_?id', 'hint']
  .forEach(function (w) { assert.ok(neverLine.split('|').indexOf(w) !== -1, 'never a secret: ' + w); });
const keysBlock = (kit.match(/var SECRET_KEYS = \[[\s\S]*?\];/) || [''])[0];
assert.ok(keysBlock.length > 0, 'secret key list');
['fl_apiKey_provider', 'fl_tokenLimit', 'fl_googleDriveClientId'].forEach(function (k) {
  assert.ok(keysBlock.indexOf("'" + k + "'") === -1, k + ' is not a secret');
});
assert.ok(/function looksLikeCredential\(v\) \{/.test(kit), 'only real key values are hunted');
// before (dff57ab9, kept verbatim): assert.ok(kit.split("/^[0-9.+-]+$/.test(s)").length === 3, 'numbers are never treated as keys or blanked');
assert.ok(kit.split("/^[0-9.+-]+$/.test(s)").length === 4, 'numbers are never treated as keys or blanked');
// H1/H2: secrets are hidden by walking parsed records, never by a text replace on JSON.
assert.ok(!/hideSecretValues/.test(code), 'the old text replace is gone');
assert.ok(!/\.split\(needle\)/.test(code) && !/\.split\(v\)\.join\(/.test(code), 'no split/join text replace');
assert.ok(/function hideSecretLeaves\(v, values, counter, depth\) \{/.test(kit), 'structured walk over string leaves');
// H3: the archive text is never edited; a broken or unchecked seal is said out loud.
assert.ok(/if \(holdsSecret\) \{ stats\.archiveLeftHome = true; return; \}/.test(kit), 'an archive holding a key stays home');
assert.ok(/sections\.archive = \{ archive: \{ file_name: file\.name, text: text, seal: seal \} \};/.test(kit), 'the archive text goes in as made');
assert.ok(/function sealOf\(parsed\) \{/.test(kit) && /archive_seal: g\.stats\.archiveSeal/.test(kit), 'the archive seal is recorded');
assert.ok(/seal !== arc\.seal \|\| seal !== kit\.archive_seal/.test(kit), 'the self-check re-checks the archive seal');
['does-not-verify', 'unchecked', 'not-packed', 'archive_left_home'].forEach(function (s2) { assert.ok(kit.indexOf(s2) !== -1, 'seal state ' + s2); });
assert.ok(/function warningsOf\(kit\) \{/.test(kit), 'honest notes');
assert.ok(/st\.unreadable && st\.unreadable\.length/.test(kit), 'unreadable parts are named');
assert.ok(/st\.sealed_chats/.test(kit) && /will not open on a new device yet/.test(kit), 'sealed chats are named');
assert.ok(/\.gmk-notes \{/.test(page), 'the page shows the notes');

// 8c. Brick 2's layers in the pack module (Hypha softs on 59c24c8b), pinned as code, not comments.
[
  ["return s.length >= 8 && s.length <= 4096 && !/^[0-9.+-]+$/.test(s) && !/^(true|false|null|none|yes|no|undefined)$/i.test(s) && s !== KEPT_LINE;", 'short keys: 8 or more, never a number'],
  ['if (looksLikeCredential(v)) return str.indexOf(v) !== -1;\n    return edgeRe(v).test(str);', 'word-like keys are found on word edges'],
  ["function edgeRe(v, flags) { return new RegExp('(^|[^A-Za-z0-9])' + escapeRe(v) + '(?=$|[^A-Za-z0-9])', flags || ''); }", 'the word edge'],
  ['if (CREDENTIAL_END_PARTS.indexOf(parts[parts.length - 1]) !== -1) return false;', 'a credential word at the end wins'],
  ['if (isNeverSecret(n)) return false;', 'never-secret by whole name parts'],
  ["var NEVER_SECRET_PARTS = ['limit', 'limits', 'provider', 'providers', 'model', 'models', 'count', 'counts', 'tokenizer', 'hint', 'hints'];", 'never-secret parts'],
  ["out = out.replace(edgeRe(sv, 'g'), function (m, edge) { counter.n += 1; return edge + KEPT_LINE; });", 'word-like keys are replaced and counted'],
  ["if (st.key_in_names && st.key_in_names.length) w.push('A saved key is written as a name inside ' + st.key_in_names.join(', ') + '. To keep it safe, Pack will stop and save nothing until it is gone.');", 'a key used as a name is warned before the tap'],
  ["if (holdsSecret) stats.archiveWhy = valueInside ? 'saved-key' : 'key-named-field';", 'the archive note says why'],
  ["if (n === 'FreeLatticeMoveKit') return;", 'brick 2 bookkeeping stays on this device'],
  ["(trust.lp_note ? ' ' + trust.lp_note : '')", 'the trust row shows the LP note'],
  ['var holds = g.secretValues.some(function (v) { return containsSecret(bytes, v); });', 'clay is hunted with the same rule'],
  ["var near = root.document.getElementById('gmk-notes-near');", 'notes go near the button'],
  ['(near || host).appendChild(nb);', 'notes go near the button when the page has the place'],
  ['noPrivateRoomMarks: noPrivateRoomMarks', 'the bring-home page asks the pack module about private rooms']
].forEach(function (c) { assert.ok(code.indexOf(c[0].replace(/\\n/g, '\n')) !== -1, 'brick 2 layer: ' + c[1]); });
assert.ok(/<div id="gmk-notes-near"><\/div>[\s\S]*<button id="gmk-pack"/.test(page), 'move.html: the notes place sits above the Pack button');
assert.ok(page.indexOf('#gmk-notes-near .gmk-notes { margin: 0 0 1rem; }') !== -1, 'move.html: the notes place is styled');
// Every line brick 2 changed in brick 1 files keeps its old code verbatim.
assert.ok((kit.match(/\/\/ before \(dff57ab9, kept verbatim\): /g) || []).length >= 18, 'the pack module keeps every changed line');
assert.ok((page.match(/<!-- before \(dff57ab9, kept verbatim\): /g) || []).length >= 2, 'move.html keeps every changed line');

// 9. Trust is a note only: nothing here can set it.
assert.ok(/note_only: true/.test(kit), 'trust is a note');
assert.ok(/'Packed at tier ' \+ level \+ ' \(' \+ pct \+ '%\)'/.test(kit), 'packed at tier X (N%)');
// The kit's level table matches the trust file it mirrors (read here as text, never run).
const safety = readAllowed(SAFETY, 'utf8');
const theirs = [];
safety.replace(/\b(\w+):\s*\{ min: (\d+),\s*time: (\d+)(?: \* 86400)?,\s*confidence: ([\d.]+),\s*rank: '(\w+)'/g,
  function (m, k, min, days, conf, rank) { theirs.push([rank, +min, +days, +conf]); });
const levelsText = (kit.match(/var LEVELS = (\[[\s\S]*?\]);/) || [])[1];
assert.ok(levelsText, 'kit level table');
const ours = JSON.parse(levelsText.replace(/'/g, '"'));
assert.strictEqual(theirs.length, 8, 'eight trust levels read');
assert.deepStrictEqual(ours, theirs, 'kit levels match the trust file');
// before (dff57ab9, kept verbatim): assert.ok(/getBalance/.test(kit) && /shouldFallbackToSeed|24 \* 3600000|48 \* 3600000/.test(kit), 'LP and the Seed fallback follow the trust file');
assert.ok(/root\.LatticeWallet && typeof root\.LatticeWallet\.getBalance === 'function'[\s\S]{0,80}Number\(root\.LatticeWallet\.getBalance\(\)\)/.test(code), 'LP uses LatticeWallet.getBalance() when it is there');
assert.ok(/24 \* 60 \* 60 \* 1000/.test(code) && /48 \* 60 \* 60 \* 1000/.test(code) && /entries\[0\]\.prior_hash !== null/.test(code), 'the Seed fallback follows the chain file');
assert.ok(/lp_note:/.test(code), 'the trust note says what the app itself counts');

// 10. A person taps; the made file is re-read and every hash checked before the download.
assert.ok(/ev\.isTrusted === false\) return;/.test(kit), 'only a real tap packs');
const iCheck = kit.indexOf('return selfCheck(blob, res.secretValues)');
const iDl = kit.indexOf('a.download = result.name');
assert.ok(iCheck !== -1 && iDl !== -1 && iCheck < iDl, 'self-check comes before the download');
assert.ok(/if \(!check\.ok\) return result;/.test(kit), 'a failed check offers no file');
assert.ok(/'freelattice-garden-' \+ d\.getFullYear\(\) \+ '-' \+ mm \+ '-' \+ dd \+ '\.json'/.test(kit), 'file name');

// 11. The page: phone first, 44px doors, one big button, only the two scripts.
assert.ok(/<meta name="viewport" content="width=device-width, initial-scale=1/.test(page), 'viewport');
assert.ok(/<button id="gmk-pack" type="button" disabled>Pack my garden<\/button>/.test(page), 'one big button');
assert.ok(/#gmk-pack \{[\s\S]*?min-height: 64px;/.test(page), 'big button height');
assert.ok(/\.doors a \{[^}]*min-height: 44px;/.test(page), '44px doors');
assert.ok(/\.gmk-row \{[^}]*min-height: 44px;/.test(page), '44px rows');
const scripts = (page.match(/<script\b[^>]*>/g) || []);
assert.deepStrictEqual(scripts, ['<script src="modules/lattice-export.js">', '<script src="modules/garden-move-kit.js">'], 'only the two scripts load');
assert.ok(!/<script>[\s\S]*?<\/script>/.test(page), 'no inline script');
assert.ok(/#0c0a1a/.test(page) && /#e8b019/.test(page) && /Georgia/.test(page), 'garden language');

// 12. The note says what, why and how to roll back.
['## What', '## Why', '## Rollback', 'v-garden-move-kit-1'].forEach(function (s) { assert.ok(note.indexOf(s) !== -1, 'note has ' + s); });

console.log('SMOKE_OK garden move kit 1');
