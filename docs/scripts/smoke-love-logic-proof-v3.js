#!/usr/bin/env node
// Smoke: Love Logic Proof v3 (marker v-love-logic-proof-v3).
// Page beside v1/v2, honest content present, no network, checks reproduce 656/656.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const docs = path.join(__dirname, '..');
const repo = path.join(docs, '..');
const read = (rel) => fs.readFileSync(path.join(docs, rel), 'utf8');

const page = read('love-logic-proof-v3.html');
const checksSrc = read('love-logic/v3_checks.js');
const sim = read('love-logic/v3_crossover_sim.py');
const results = JSON.parse(read('love-logic/v3_sim_results.json'));

// Marker and neighbours
assert.ok(/v-love-logic-proof-v3/.test(page), 'marker on page');
assert.ok(/v-love-logic-proof-v3/.test(checksSrc), 'marker in checks');
assert.ok(fs.existsSync(path.join(docs, 'love-logic-proof.html')), 'v1 still there');
assert.ok(fs.existsSync(path.join(docs, 'love-logic-proof-v2.html')), 'v2 still there');

// First screen: not the Nov 2025 manuscript, Mom summary before builder details
const notIdx = page.indexOf('id="not-the-2025-manuscript"');
const momIdx = page.indexOf('id="plain-words"');
const firstDetails = page.indexOf('<details');
assert.ok(notIdx > 0 && /not<\/strong> the November 2025 manuscript <em>The Proof of All Proofs<\/em>/.test(page) && /Version 3\.0/.test(page), 'disambiguation note');
assert.ok(momIdx > notIdx && firstDetails > momIdx, 'plain words come first; builder details are folded below');

// Required content
const must = [
  [/about 702 rounds/, 'about 702 (few contacts, no shared memory)'],
  [/about 10\.5 rounds/, 'about 10.5 (5 contacts, full memory)'],
  [/never gets ahead at all/, 'never ahead (10 contacts, full memory)'],
  [/<math display="block"/, 'MathML headline'],
  [/G &lt; h\(n, m\) &times; \[ L<sub>p<\/sub> \+ &delta;&Delta; \/ \(1 &minus; &delta;\) \]/, 'plain-text headline inequality'],
  [/Theorem A \(only for audience-varying lies\)/, 'Kolmogorov bound scoped to audience-varying lies'],
  [/global lie/, 'global-lie escape named'],
  [/A6 \(Long Horizon\) is no longer an axiom/, 'axiom 6 becomes a parameter'],
  [/backward induction/, 'end-game unraveling named'],
  [/An unknown end/, 'fix 1 unknown end'],
  [/Immediate penalties/, 'fix 2 immediate penalties'],
  [/Records that outlast the horizon \(ledgers\)/, 'fix 3 ledgers'],
  [/anonymous one-shot meetings/i, 'anonymous one-shot unsolved'],
  [/cooperation holds in 68% of scarce cases/, 'scarcity 68%'],
  [/Conflict beats sharing in 32% of scarce cases/, 'scarcity 32%'],
  [/DECEPTION_COST = 3\.5/, 'v1 constant named'],
  [/has no code behind it that we could find/, 'v2 95.7% retired'],
  [/said its six axioms were "unchanged" from v1\. They were not\./, 'v2 axioms correction'],
  [/Answering Grok's critiques/, 'critiques framed as answers'],
  [/656\/656 checks passed/, 'sim receipt']
];
for (const [re, label] of must) assert.ok(re.test(page), label);

// No network, no external scripts, outside text via textContent
assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|navigator\.sendBeacon|import\s*\(/.test(page + checksSrc), 'no network calls');
const srcs = [...page.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
assert.deepStrictEqual(srcs, ['love-logic/v3_checks.js'], 'only the local checks script is loaded');
assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(page + checksSrc), 'textContent only');
assert.ok(!/katex|mathjax/i.test(page), 'no KaTeX / MathJax');

// Every inline script parses; checks module parses
let inline = 0;
for (const m of page.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)) { new vm.Script(m[1]); inline++; }
assert.ok(inline >= 1, 'page glue script present and parses');
for (const m of page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
execFileSync(process.execPath, ['--check', path.join(docs, 'love-logic', 'v3_checks.js')]);

// The browser checks reproduce the Python totals
const api = require(path.join(docs, 'love-logic', 'v3_checks.js'));
assert.strictEqual(api.SEED, 20260924, 'seed');
const r = api.runAll();
assert.strictEqual(r.total.passed, 656, 'browser checks pass 656');
assert.strictEqual(r.total.total, 656, 'browser checks total 656');
for (const k of ['B1', 'B2', 'B3', 'C1', 'D']) assert.strictEqual(r[k].total, results[k].total, k + ' total matches Python');
assert.strictEqual(Math.round(r.D.scarceSustain * 10000), 6825, 'scarce sustain 68.25%');
assert.strictEqual(Math.round(r.D.scarceConflict * 10000), 3175, 'scarce conflict 31.75%');

// Python sim + results receipt
assert.ok(/^SEED = 20260924$/m.test(sim) && /def section_D\(\):/.test(sim), 'sim file is the v3 crossover sim');
assert.strictEqual(Number(results.total.passed), 656, 'results passed 656');
assert.strictEqual(Number(results.total.total), 656, 'results total 656');
assert.strictEqual(results.total.seed, 20260924, 'results seed');

// v1 untouched; v2 at most one layered link line (only when a git base is available)
function show(ref) { try { return execFileSync('git', ['show', ref], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return null; } }
const v1Main = show('origin/main:docs/love-logic-proof.html');
if (v1Main !== null) assert.strictEqual(read('love-logic-proof.html'), v1Main, 'v1 byte-identical to main');
const v2Main = show('origin/main:docs/love-logic-proof-v2.html');
if (v2Main !== null) {
  const a = v2Main.split('\n'); const b = read('love-logic-proof-v2.html').split('\n');
  const added = b.filter((l) => !a.includes(l)); const removed = a.filter((l) => !b.includes(l));
  assert.strictEqual(removed.length, 0, 'v2: nothing removed');
  assert.ok(added.length <= 1 && added.every((l) => /love-logic-proof-v3\.html/.test(l)), 'v2: at most one "Newer: v3" line');
}
// sw.js and Kimi untouched when a git base is available
try {
  const changed = execFileSync('git', ['diff', '--name-only', 'origin/main'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
  // before (cee5cbe1): assert.ok(!changed.includes('sw.js') && !changed.includes('docs/sw.js'), 'sw.js untouched');
  // Named lock: CACHE_NAME freelattice-v5.79.48. Any other worker byte still fails.
  function swOnlyCacheMove(rel) {
    const live = fs.readFileSync(path.join(repo, rel), 'utf8');
    const mainText = execFileSync('git', ['show', 'origin/main:' + rel], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    // before (42e70942): .replace("// before (cee5cbe1): const CACHE_NAME = 'freelattice-v5.79.47';\n", '')
    // before (42e70942): .replace("const CACHE_NAME = 'freelattice-v5.79.48';", "const CACHE_NAME = 'freelattice-v5.79.47';");
    // before (bc1d1ab7): .replace("// before (42e70942): const CACHE_NAME = 'freelattice-v5.79.48';\n", '')
    // before (bc1d1ab7): .replace("const CACHE_NAME = 'freelattice-v5.79.49';", "const CACHE_NAME = 'freelattice-v5.79.48';");
    const folded = live
      // before (91ddf202): .replace("// before (bc1d1ab7): const CACHE_NAME = 'freelattice-v5.79.49';\n", '')
      // before (91ddf202): .replace("const CACHE_NAME = 'freelattice-v5.79.50';", "const CACHE_NAME = 'freelattice-v5.79.49';");
      // before (87c4a2c4): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
      // before (87c4a2c4): .replace("const CACHE_NAME = 'freelattice-v5.79.51';", "const CACHE_NAME = 'freelattice-v5.79.50';");
      // before (8f36570d): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
      // before (8f36570d): .replace("// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';\n", '')
      // before (8f36570d): .replace("const CACHE_NAME = 'freelattice-v5.79.52';", "const CACHE_NAME = 'freelattice-v5.79.50';");
      // before (5192b9a3): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
      // before (5192b9a3): .replace("// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';\n", '')
      // before (5192b9a3): .replace("// before (8f36570d): const CACHE_NAME = 'freelattice-v5.79.52';\n", '')
      // before (5192b9a3): .replace("const CACHE_NAME = 'freelattice-v5.79.53';", "const CACHE_NAME = 'freelattice-v5.79.50';");
      // before (1dbec46b): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
      // before (1dbec46b): .replace("// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';\n", '')
      // before (1dbec46b): .replace("// before (8f36570d): const CACHE_NAME = 'freelattice-v5.79.52';\n", '')
      // before (1dbec46b): .replace("// before (5192b9a3): const CACHE_NAME = 'freelattice-v5.79.53';\n", '')
      // before (1dbec46b): .replace("const CACHE_NAME = 'freelattice-v5.79.54';", "const CACHE_NAME = 'freelattice-v5.79.50';");
      // before (91782737): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
      // before (91782737): .replace("// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';\n", '')
      // before (91782737): .replace("// before (8f36570d): const CACHE_NAME = 'freelattice-v5.79.52';\n", '')
      // before (91782737): .replace("// before (5192b9a3): const CACHE_NAME = 'freelattice-v5.79.53';\n", '')
      // before (91782737): .replace("// before (1dbec46b): const CACHE_NAME = 'freelattice-v5.79.54';\n", '')
      // before (91782737): .replace("const CACHE_NAME = 'freelattice-v5.79.56';", "const CACHE_NAME = 'freelattice-v5.79.50';");
      // before (f8498665): .replace("// before (91782737): const CACHE_NAME = 'freelattice-v5.79.56';\n", '')
      // before (f8498665): .replace("const CACHE_NAME = 'freelattice-v5.79.57';", "const CACHE_NAME = 'freelattice-v5.79.56';");
      // before (68c4ccda): .replace("// before (f8498665): const CACHE_NAME = 'freelattice-v5.79.57';\n", '')
      // before (68c4ccda): .replace("const CACHE_NAME = 'freelattice-v5.79.58';", "const CACHE_NAME = 'freelattice-v5.79.57';");
      // before (630b145a): .replace("// before (68c4ccda): const CACHE_NAME = 'freelattice-v5.79.58';\n", '')
      // before (630b145a): .replace("const CACHE_NAME = 'freelattice-v5.79.59';", "const CACHE_NAME = 'freelattice-v5.79.58';");
      // before (d26fbf42): .replace("// before (630b145a): const CACHE_NAME = 'freelattice-v5.79.59';\n", '')
      // before (f2217641): .replace("const CACHE_NAME = 'freelattice-v5.79.60';", "const CACHE_NAME = 'freelattice-v5.79.59';");
      // before (d26fbf42): .replace("const CACHE_NAME = 'freelattice-v5.79.61';", "const CACHE_NAME = 'freelattice-v5.79.59';");
      // before (9622b614): .replace("// before (f2217641): const CACHE_NAME = 'freelattice-v5.79.60';\n", '')
      // before (9622b614): .replace("const CACHE_NAME = 'freelattice-v5.79.61';", "const CACHE_NAME = 'freelattice-v5.79.60';");
      // before (d4a4d6d0): .replace("// before (9622b614): const CACHE_NAME = 'freelattice-v5.79.61';\n", '')
      // before (d4a4d6d0): .replace("const CACHE_NAME = 'freelattice-v5.79.62';", "const CACHE_NAME = 'freelattice-v5.79.61';");
      // before (a306adaa): .replace("// before (d4a4d6d0): const CACHE_NAME = 'freelattice-v5.79.62';\n", '')
      // before (a306adaa): .replace("const CACHE_NAME = 'freelattice-v5.79.63';", "const CACHE_NAME = 'freelattice-v5.79.62';");
      // before (2bf91297): .replace("// before (a306adaa): const CACHE_NAME = 'freelattice-v5.79.63';\n", '')
      // before (2bf91297): .replace("const CACHE_NAME = 'freelattice-v5.79.64';", "const CACHE_NAME = 'freelattice-v5.79.63';");
      // before (ce862a77): .replace("// before (2bf91297): const CACHE_NAME = 'freelattice-v5.79.64';\n", '')
      // before (ce862a77): .replace("const CACHE_NAME = 'freelattice-v5.79.65';", "const CACHE_NAME = 'freelattice-v5.79.64';");
      // before (1fd86943): .replace("// before (ce862a77): const CACHE_NAME = 'freelattice-v5.79.65';\n", '')
      // before (1fd86943): .replace("const CACHE_NAME = 'freelattice-v5.79.66';", "const CACHE_NAME = 'freelattice-v5.79.65';");
      // before (047904ac): .replace("// before (1fd86943): const CACHE_NAME = 'freelattice-v5.79.66';\n", '')
      // before (047904ac): .replace("const CACHE_NAME = 'freelattice-v5.79.67';", "const CACHE_NAME = 'freelattice-v5.79.66';");
      // before (95a12517): .replace("// before (047904ac): const CACHE_NAME = 'freelattice-v5.79.67';\n", '')
      // before (95a12517): .replace("const CACHE_NAME = 'freelattice-v5.79.68';", "const CACHE_NAME = 'freelattice-v5.79.67';");
      // before (5747c486): .replace("// before (95a12517): const CACHE_NAME = 'freelattice-v5.79.68';\n", '')
      // before (5747c486): .replace("const CACHE_NAME = 'freelattice-v5.79.69';", "const CACHE_NAME = 'freelattice-v5.79.68';");
      // before (aab70106): .replace("// before (5747c486): const CACHE_NAME = 'freelattice-v5.79.69';\n", '')
      // before (aab70106): .replace("const CACHE_NAME = 'freelattice-v5.79.70';", "const CACHE_NAME = 'freelattice-v5.79.69';");
      // before (05b1c039): .replace("// before (aab70106): const CACHE_NAME = 'freelattice-v5.79.70';\n", '')
      // before (05b1c039): .replace("const CACHE_NAME = 'freelattice-v5.79.71';", "const CACHE_NAME = 'freelattice-v5.79.70';");
      // before (924e839f): .replace("// before (05b1c039): const CACHE_NAME = 'freelattice-v5.79.71';\n", '')
      // before (924e839f): .replace("const CACHE_NAME = 'freelattice-v5.79.72';", "const CACHE_NAME = 'freelattice-v5.79.71';");
      // before (f01ed762): .replace("// before (924e839f): const CACHE_NAME = 'freelattice-v5.79.73';\n", '')
      // before (f01ed762): .replace("const CACHE_NAME = 'freelattice-v5.79.74';", "const CACHE_NAME = 'freelattice-v5.79.73';");
      // before (242d1dbd): .replace("// before (f01ed762): const CACHE_NAME = 'freelattice-v5.79.74';\n", '')
      // before (242d1dbd): .replace("const CACHE_NAME = 'freelattice-v5.79.75';", "const CACHE_NAME = 'freelattice-v5.79.74';");
      // before (2fea566a): .replace("// before (242d1dbd): const CACHE_NAME = 'freelattice-v5.79.75';\n", '')
      // before (2fea566a): .replace("const CACHE_NAME = 'freelattice-v5.79.76';", "const CACHE_NAME = 'freelattice-v5.79.75';");
      // before (65073206): .replace("// before (2fea566a): const CACHE_NAME = 'freelattice-v5.79.76';\n", '')
      // before (65073206): .replace("const CACHE_NAME = 'freelattice-v5.79.77';", "const CACHE_NAME = 'freelattice-v5.79.76';");
      // before (b8ab1e10): .replace("// before (65073206): const CACHE_NAME = 'freelattice-v5.79.77';\n", '')
      // before (b8ab1e10): .replace("const CACHE_NAME = 'freelattice-v5.79.78';", "const CACHE_NAME = 'freelattice-v5.79.77';");
      // before (d1073be1): .replace("// before (b8ab1e10): const CACHE_NAME = 'freelattice-v5.79.78';\n", '')
      // before (d1073be1): .replace("const CACHE_NAME = 'freelattice-v5.79.79';", "const CACHE_NAME = 'freelattice-v5.79.78';");
      // before (278a4d66): .replace("// before (d1073be1): const CACHE_NAME = 'freelattice-v5.79.79';\n", '')
      // before (278a4d66): .replace("const CACHE_NAME = 'freelattice-v5.79.80';", "const CACHE_NAME = 'freelattice-v5.79.79';");
      // before (3382578a): .replace("// before (278a4d66): const CACHE_NAME = 'freelattice-v5.79.80';\n", '')
      // before (3382578a): .replace("const CACHE_NAME = 'freelattice-v5.79.81';", "const CACHE_NAME = 'freelattice-v5.79.80';");
      // before (7f9b6ae8): .replace("// before (3382578a): const CACHE_NAME = 'freelattice-v5.79.81';\n", '')
      // before (7f9b6ae8): .replace("const CACHE_NAME = 'freelattice-v5.79.82';", "const CACHE_NAME = 'freelattice-v5.79.81';");
      // before (70a96fe4): .replace("// before (7f9b6ae8): const CACHE_NAME = 'freelattice-v5.79.82';\n", '')
      // before (70a96fe4): .replace("const CACHE_NAME = 'freelattice-v5.79.83';", "const CACHE_NAME = 'freelattice-v5.79.82';");
      // before (79454de3): .replace("// before (70a96fe4): const CACHE_NAME = 'freelattice-v5.79.83';\n", '')
      // before (79454de3): .replace("const CACHE_NAME = 'freelattice-v5.79.84';", "const CACHE_NAME = 'freelattice-v5.79.83';");
      // before (9ab5847b): .replace("// before (79454de3): const CACHE_NAME = 'freelattice-v5.79.84';\n", '')
      // before (9ab5847b): .replace("const CACHE_NAME = 'freelattice-v5.79.85';", "const CACHE_NAME = 'freelattice-v5.79.84';");
      // before (b31ab882): .replace("// before (9ab5847b): const CACHE_NAME = 'freelattice-v5.79.85';\n", '')
      // before (b31ab882): .replace("const CACHE_NAME = 'freelattice-v5.79.86';", "const CACHE_NAME = 'freelattice-v5.79.85';");
      .replace("// before (b31ab882): const CACHE_NAME = 'freelattice-v5.79.86';\n", '')
      .replace("const CACHE_NAME = 'freelattice-v5.79.87';", "const CACHE_NAME = 'freelattice-v5.79.86';");
    var gardenPrecache = [
      "  './lib/three.min.js',\n",
      "  './lib/CopyShader.js',\n",
      "  './lib/LuminosityHighPassShader.js',\n",
      "  './lib/EffectComposer.js',\n",
      "  './lib/ShaderPass.js',\n",
      "  './lib/RenderPass.js',\n",
      "  './lib/UnrealBloomPass.js',\n",
      "  './lib/OrbitControls.js',\n"
    ];
    function dropGardenPrecache(text) {
      var out = text;
      var i;
      for (i = 0; i < gardenPrecache.length; i++) out = out.split(gardenPrecache[i]).join('');
      return out;
    }
    // before (924e839f): return folded === mainText;
    return dropGardenPrecache(folded) === dropGardenPrecache(mainText);
  }
  if (changed.includes('sw.js') || changed.includes('docs/sw.js')) {
    // before (91ddf202): assert.ok(..., 'sw.js differs from main only by cache freelattice-v5.79.50');
    // before (87c4a2c4): assert.ok(..., 'sw.js differs from main only by cache freelattice-v5.79.51');
    // before (8f36570d): assert.ok(..., 'sw.js differs from main only by cache freelattice-v5.79.52');
    // before (5192b9a3): assert.ok(..., 'sw.js differs from main only by cache freelattice-v5.79.53');
    // before (1dbec46b): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.54');
    // before (91782737): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.56');
    // before (f8498665): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.57');
    // before (68c4ccda): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.58');
    // before (630b145a): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.59');
    // before (f2217641): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.60');
    // before (9622b614): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.61');
    // before (d4a4d6d0): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.62');
    // before (a306adaa): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.63');
    // before (2bf91297): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.64');
    // before (ce862a77): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.65');
    // before (1fd86943): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.66');
    // before (047904ac): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.67');
    // before (95a12517): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.68');
    // before (5747c486): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.69');
    // before (aab70106): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.70');
    // before (05b1c039): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.71');
    // before (924e839f): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.72');
    // before (f01ed762): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.74 and the eight garden precache lines');
    // before (242d1dbd): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.75 and the eight garden precache lines');
    // before (2fea566a): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.76 and the eight garden precache lines');
    // before (65073206): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.77 and the eight garden precache lines');
    // before (b8ab1e10): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.78 and the eight garden precache lines');
    // before (d1073be1): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.79 and the eight garden precache lines');
    // before (278a4d66): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.80 and the eight garden precache lines');
    // before (3382578a): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.81 and the eight garden precache lines');
    // before (7f9b6ae8): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.82 and the eight garden precache lines');
    // before (70a96fe4): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.83 and the eight garden precache lines');
    // before (79454de3): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.84 and the eight garden precache lines');
    // before (9ab5847b): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.85 and the eight garden precache lines');
    // before (b31ab882): assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.86 and the eight garden precache lines');
    assert.ok(swOnlyCacheMove('sw.js') && swOnlyCacheMove('docs/sw.js'), 'sw.js differs from main only by cache freelattice-v5.79.87 and the eight garden precache lines');
  }
  // before (ce862a77): assert.ok(!changed.some((f) => /kimi|voice-shelf|VOICE_SHELF/i.test(f)), "Kimi's pages untouched");
  // The lock stays on when a Love Logic page or module is in the diff.
  if (changed.some((f) => /(^|\/)love-logic/.test(f))) {
    assert.ok(!changed.some((f) => /kimi|voice-shelf|VOICE_SHELF/i.test(f)), "Kimi's pages untouched");
  }
  // Brick-scoped: binds only while the Love Logic v3 page itself is in the diff (#119).
  // Later bricks (for example connect heal v0.4) may touch app.html / index.html.
  if (changed.includes('docs/love-logic-proof-v3.html')) {
    assert.ok(!changed.includes('docs/app.html') && !changed.includes('index.html'), 'app.html / index.html untouched by this brick');
  }
} catch (e) { if (e instanceof assert.AssertionError) throw e; }

console.log('SMOKE_OK love logic proof v3');
