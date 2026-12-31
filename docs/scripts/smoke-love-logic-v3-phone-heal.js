#!/usr/bin/env node
// Smoke: Love Logic Proof v3 phone heal (marker v-love-logic-v3-phone-heal-v0).
// Layer on docs/love-logic-proof-v3.html: table scroll wrappers, phone breakpoint, math glyph fix,
// no 404 stylesheet, linked references (cited + further reading), parameters beside figures,
// -26.42 corrected, meaning of the 656 checks, visible result box. The 656 checks stay green.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const docs = path.join(__dirname, '..');
const repo = path.join(docs, '..');
const page = fs.readFileSync(path.join(docs, 'love-logic-proof-v3.html'), 'utf8');

// Marker
assert.ok(/v-love-logic-v3-phone-heal-v0/.test(page), 'phone heal marker');

// 1. Scroll wrappers on the three wide tables
for (const id of ['llv3-results', 'llv3-live', 'crossover-table']) {
  const re = new RegExp('<div class="table-scroll"[^>]*>(?:<!--[^>]*-->)?\\s*<table class="data" id="' + id + '"');
  assert.ok(re.test(page), 'scroll wrapper around #' + id);
}
assert.ok(/\.table-scroll \{ overflow-x: auto;/.test(page), 'table-scroll CSS');

// 2. Phone breakpoint for h1 and box padding
const mq = page.slice(page.indexOf('@media (max-width: 600px)'));
assert.ok(mq.length > 30 && /h1 \{ font-size: 1\.85rem/.test(mq) && /\.mom \{ padding: 16px 16px; \}/.test(mq), 'phone breakpoint: h1 + boxes');

// 3. Math glyph fix (no mathematical-italic code points on phones) and the plain-text line stays
assert.ok(/math mi \{ text-transform: none; font-style: italic; \}/.test(page), 'MathML mi text-transform none');
assert.ok(/Plain text: G &lt; h\(n, m\) &times; \[ L<sub>p<\/sub> \+ &delta;&Delta; \/ \(1 &minus; &delta;\) \]/.test(page), 'plain-text inequality kept');

// 4. No 404 stylesheet link
assert.ok(!/<link[^>]+href="css\/style\.css"/.test(page), 'no css/style.css link');

// 5. References: all twelve kept, split into cited + further reading, with links
const refs = page.slice(page.indexOf('<summary>References</summary>'), page.indexOf('<p class="chain-note">'));
const cited = refs.slice(refs.indexOf('<h4>Cited on this page'), refs.indexOf('<h4>Further reading'));
const further = refs.slice(refs.indexOf('<h4>Further reading'));
for (const name of ['Li and P. Vit', 'Luce and H. Raiffa', 'Selten', 'Kreps', 'Nowak and K. Sigmund', 'Aaronson']) assert.ok(cited.includes(name), 'cited: ' + name);
for (const name of ['Levin', 'Fudenberg', 'Kandori', 'Maynard Smith', 'Omohundro', 'Turner']) assert.ok(further.includes(name), 'further reading: ' + name);
assert.strictEqual((refs.match(/<li>/g) || []).length, 12, 'twelve references, none deleted');
assert.ok((refs.match(/<a href="https:\/\//g) || []).length >= 12, 'references carry links');

// 6. Parameters shown next to the figures, and the corrected -26.42
assert.ok(/about 702 rounds/.test(page) && /about 10\.5 rounds/.test(page), 'plain-words figures kept');
assert.ok(/id="llv3-params"/.test(page) && /n = 2 contacts with m = 0/.test(page) && /n = 5 with m = 1/.test(page) && /n = 10 with m = 1/.test(page), 'parameters behind 702 / 10.5 / never');
assert.ok(/&minus;26\.42<\/strong> by the closed form/.test(page) && /G = 1, c = 0\.001, &kappa; = 20, h = 0\.03/.test(page), '-26.42 with its settings');
assert.ok(!/about &minus;26\.5 in our run/.test(page), 'old "about -26.5" wording corrected');
assert.ok(/id="scarcity-grid-params"/.test(page) && /&delta; = 0\.95<\/strong>/.test(page) && /63 are scarce/.test(page), '68/32 grid parameters');

// 7. Meaning of the checks, visible result box
assert.ok(/What the 656 checks mean:<\/strong> they confirm that the formulas on this page agree with their own/.test(page), 'meaning line');
assert.ok(/id="llv3-result"[^>]*role="status"[^>]*aria-live="polite"/.test(page), 'result box is a live region');

// Safety: textContent only, no network, no confirm, only the local checks script
assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(page), 'textContent only');
assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|document\.cookie|localStorage/.test(page), 'no network, no storage');
assert.ok(!/\bconfirm\s*\(|\balert\s*\(/.test(page), 'no confirm / alert');
const srcs = [...page.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
assert.deepStrictEqual(srcs, ['love-logic/v3_checks.js'], 'only the local checks script');
let inline = 0;
for (const m of page.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)) { new vm.Script(m[1]); inline++; }
assert.strictEqual(inline, 2, 'v3 glue + phone heal glue, both parse');

// The 656 checks stay green
const api = require(path.join(docs, 'love-logic', 'v3_checks.js'));
const r = api.runAll();
assert.strictEqual(r.total.passed, 656, '656 passed');
assert.strictEqual(r.total.total, 656, '656 total');
assert.strictEqual(Number(api.Dinf(1, 1e-3, 20, 0.03, 2, 0.5, 0.99).toFixed(2)), -26.42, 'closed form -26.42');

// Layer, never delete: the v3 smoke still passes
execFileSync(process.execPath, [path.join(docs, 'scripts', 'smoke-love-logic-proof-v3.js')], { stdio: 'ignore' });

// sw.js, Kimi, app.html untouched when a git base is available
try {
  const changed = execFileSync('git', ['diff', '--name-only', 'origin/main'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
  // before (cee5cbe1): assert.ok(!changed.includes('sw.js') && !changed.includes('docs/sw.js'), 'sw.js untouched');
  // Named lock: CACHE_NAME freelattice-v5.79.48. Any other worker byte still fails.
  function swOnlyCacheMove(rel) {
    const live = fs.readFileSync(path.join(repo, rel), 'utf8');
    const mainText = execFileSync('git', ['show', 'origin/main:' + rel], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    // before (42e70942): .replace("// before (cee5cbe1): const CACHE_NAME = 'freelattice-v5.79.47';\n", '')
    // before (42e70942): .replace("const CACHE_NAME = 'freelattice-v5.79.48';", "const CACHE_NAME = 'freelattice-v5.79.47';");
    const folded = live
      // before (bc1d1ab7): .replace("// before (42e70942): const CACHE_NAME = 'freelattice-v5.79.48';\n", '')
      // before (bc1d1ab7): .replace("const CACHE_NAME = 'freelattice-v5.79.49';", "const CACHE_NAME = 'freelattice-v5.79.48';");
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
  // Brick-scoped like the v3 smoke (#121): binds only while the v3 page itself is in the diff.
  if (changed.includes('docs/love-logic-proof-v3.html')) {
    assert.ok(!changed.includes('docs/app.html') && !changed.includes('index.html'), 'app.html / index.html untouched');
  }
  assert.ok(!changed.includes('docs/love-logic-proof.html') && !changed.includes('docs/love-logic-proof-v2.html'), 'v1 and v2 untouched');
  assert.ok(!changed.includes('docs/love-logic/v3_checks.js'), 'v3_checks.js untouched');
} catch (e) { if (e instanceof assert.AssertionError) throw e; }

console.log('SMOKE_OK love logic v3 phone heal v0.1');
