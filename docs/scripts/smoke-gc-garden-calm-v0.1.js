#!/usr/bin/env node
// Smoke for Garden calm v0.1. Node only. It does not bind a port.
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var repo = path.join(__dirname, '..', '..');
var passed = 0;
function ok(cond, msg) {
  if (!cond) {
    console.error('FAIL ' + msg);
    process.exit(1);
  }
  passed++;
}
function read(rel) { return fs.readFileSync(path.join(repo, rel), 'utf8'); }
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

var garden = read('docs/modules/fractal-garden.js');
var twin = read('modules/fractal-garden.js');
ok(garden === twin, 'docs and modules fractal-garden.js are byte-identical');
ok(garden.indexOf('// before (79fff152): bodyRing.scale.setScalar(scale);') !== -1, 'ring before-comment names 79fff152');
ok(garden.indexOf('bodyRing.scale.setScalar(sizeMult * (1 + heartbeat * 0.03));') !== -1, 'ring setScalar uses heartbeat * 0.03');
ok(/ud\.coreMesh\.scale\.setScalar\(scale\)/.test(garden) && /ud\.wireMesh\.scale\.setScalar\(scale\)/.test(garden), 'coreMesh and wireMesh still use scale');
ok(/var scale = sizeMult \* \(1 \+ heartbeat \* 0\.08\)/.test(garden), 'scale variable still uses heartbeat * 0.08');
ok(!/bodyRing\.scale\.setScalar\([^)\n]*0\.08/.test(garden), 'no 0.08 on a ring setScalar line');
garden.split('\n').forEach(function (line, i) {
  if (/setScalar/.test(line) && /0\.08/.test(line) && /[Rr]ing/.test(line) && line.indexOf('//') !== 0) {
    ok(false, '0.08 sits on a ring setScalar line ' + (i + 1));
  }
});

var helperStart = garden.indexOf('function gardenReducedMotion()');
var helperEnd = garden.indexOf('function refreshGardenReducedMotion');
ok(helperStart !== -1 && helperEnd > helperStart, 'gardenReducedMotion helper exists');
var helper = garden.slice(helperStart, helperEnd);
ok(helper.indexOf('matchMedia') !== -1 && helper.indexOf('(prefers-reduced-motion: reduce)') !== -1, 'helper reads matchMedia');
ok(helper.indexOf("getItem('fl_reduce_motion')") !== -1, 'helper reads fl_reduce_motion');
ok(helper.indexOf('setItem') === -1 && helper.indexOf('removeItem') === -1, 'helper source has no setItem and no removeItem');
ok(helper.indexOf('fl_clay') === -1, 'helper does not mention fl_clay');

ok(/if \(gardenReducedMotionOn\) heartbeat = GARDEN_HELD_HEARTBEAT;/.test(garden), 'luminos heartbeat holds at 0.5');
ok(/var tide = gardenReducedMotionOn \? GARDEN_HELD_TIDE : tideOpacity\(t\)/.test(garden), 'seed rings hold a fixed tide');
ok(/var etide = gardenReducedMotionOn \? GARDEN_HELD_TIDE : tideOpacity\(et\)/.test(garden), 'evolution rings hold a fixed tide');
ok(/if \(gardenReducedMotionOn\) cycle = GARDEN_HELD_TIDE;/.test(garden), 'big sweeping rings hold a fixed tide');
ok(/ud\.modeOpacity \+= \(ud\.modeOpacityTarget - ud\.modeOpacity\) \* fadeRate/.test(garden), 'seed modeOpacity easing stays');
ok(/const pulse = gardenReducedMotionOn \? GARDEN_HELD_PULSE/.test(garden), 'dodecahedron pulse holds at 0.5');
ok(/const breathCycle = gardenReducedMotionOn \? GARDEN_HELD_BREATH/.test(garden), 'dodecahedron breathCycle holds');
ok(/var centerTide = gardenReducedMotionOn \? GARDEN_HELD_CENTER_TIDE : tideOpacity\(centerTNorm\)/.test(garden), 'centerTide holds');
ok(/refreshGardenReducedMotion\(\)/.test(garden) && /addEventListener\('change'/.test(garden), 'flag refreshes on the media change and from animate');

var glines = garden.split('\n');
var guarded = 0;
glines.forEach(function (line, i) {
  if (line.indexOf('orbitControls.autoRotate = true') === -1) return;
  if (/^\s*\/\//.test(line)) return;
  var near = glines.slice(Math.max(0, i - 3), i + 1).join('\n');
  ok(/gardenReducedMotionOn/.test(near), 'autoRotate = true is guarded (line ' + (i + 1) + ')');
  guarded++;
});
ok(guarded >= 4, 'at least four live autoRotate true sites are guarded (' + guarded + ')');

var corner = read('docs/modules/clay-corner.js');
ok(corner.indexOf("yesBtn.id = 'fl-clay-corner-yes'") !== -1, 'Yes button id is fl-clay-corner-yes');
ok(corner.indexOf('Yes, show the clay corner') !== -1, 'Yes words stay');
ok(corner.indexOf("yesBtn.addEventListener('click', function () { setOn(true); })") !== -1, 'Yes still calls setOn(true)');
ok(corner.indexOf('#fl-clay-corner-yes{') !== -1, 'pill rule is scoped to the Yes id');
ok(corner.indexOf('border-radius:22px') !== -1 && corner.indexOf('rgba(10,14,26,0.88)') !== -1, 'pill is dark and rounded');
ok(corner.indexOf('var(--accent, #d4a017)') !== -1 && corner.indexOf('border-style:solid') !== -1, 'pill uses a solid gold border');
ok(corner.indexOf('#fl-clay-corner button{display:block;width:100%;min-height:44px;min-width:44px;box-sizing:border-box;margin:4px 0 0;}') !== -1, 'shared button rule is unchanged so Mute is not restyled');
ok(corner.indexOf('#fl-clay-corner-mute{') === -1, 'no mute-only restyle rule');
// before (924e839f): ok(corner.indexOf("muteBtn.id = 'fl-clay-corner-mute'") !== -1, 'mute id stays');
ok(stripComments(corner).indexOf("muteBtn.id = 'fl-clay-corner-mute'") === -1, 'corner mute id is not live');
ok(/before \(924e839f\)[\s\S]{0,900}muteBtn\.id = 'fl-clay-corner-mute'/.test(corner), 'old mute id stays as a before comment');
// before (924e839f): ok(/if \(muteBtn\) muteBtn\.style\.display = on \? 'block' : 'none';/.test(corner), 'paintChrome still toggles mute display');
ok(stripComments(corner).indexOf('if (muteBtn) muteBtn.style.display') === -1, 'paintChrome no longer toggles a corner mute');
var live = stripComments(corner);
ok(live.indexOf("box.style.top = '72px'") === -1 && live.indexOf('top:72px') === -1, 'no live top:72px fallback');
ok(/before \(77beee8a\)[\s\S]{0,500}box\.style\.top = '72px'/.test(corner), 'old top:72px fallback remains only as a before comment');
ok(!/setItem\(\s*['"]fl_clay['"]/.test(corner) && !/setItem\(\s*['"]fl_clay['"]/.test(garden), 'no fl_clay write in the touched modules');
ok(corner.indexOf('header h1') !== -1 && corner.indexOf('#latticePointsBadge') !== -1 && corner.indexOf('#flTabNav') !== -1 && corner.indexOf('#flMobileNav') !== -1, 'placement knows the title, the LP chip, the tab strip, and the phone nav');

var brush = cp.spawnSync('git', ['diff', '--name-only', 'origin/main', '--', 'docs/modules/clay-voice-brush.js', 'modules/clay-voice-brush.js'], { cwd: repo, encoding: 'utf8' });
ok(brush.status === 0 && !String(brush.stdout || '').trim(), 'clay-voice-brush.js is not in the diff from origin/main');

console.log('PASS smoke-gc-garden-calm-v0.1 (' + passed + ' checks)');
