#!/usr/bin/env node
// File-only smoke: mind sheet polish v0.1.
// The sheet stays above the phone nav, focus stays inside it, and a v1 pick
// does not call remember(). Reads the twins. Never opens a browser.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const repo = path.join(__dirname, '..', '..');

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), 'utf8');
}
function between(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(a !== -1 && b !== -1, 'missing slice ' + start);
  return src.slice(a, b);
}
function liveLines(src) {
  return src.split('\n').filter(function (line) {
    const t = line.trim();
    if (t.indexOf('before (') !== -1) return false;
    if (t.indexOf('//') === 0 || t.indexOf('/*') === 0 || t.indexOf('*') === 0) return false;
    return true;
  }).join('\n');
}

const app = read('docs/app.html');
const index = read('index.html');
const snow = read('docs/modules/snowflake-search.js');
assert.strictEqual(app, index, 'twins match');

assert.ok(app.indexOf('/* before (77beee8a):   z-index: 80; */') !== -1, 'old sheet z-index stays');
// before (28fefa17): assert.ok(/\.fl-mind-sheet \{[\s\S]*?z-index:\s*9999;/.test(app), 'sheet z-index is 9999');
assert.ok(app.indexOf('/* before (28fefa17):   z-index: 9999; */') !== -1, 'bare 9999 stays as a before comment');
assert.ok(/\.fl-mind-sheet \{[\s\S]*?z-index:\s*var\(--fl-z-sheet,\s*9999\);/.test(app), 'sheet z-index uses the named scale');
const phone = between(app, '@media (max-width: 600px) {\n  .fl-mind-sheet {', '}');
assert.ok(phone.indexOf('/* before (77beee8a):   bottom: 12px; */') !== -1, 'old phone bottom stays');
assert.ok(phone.indexOf('bottom: calc(64px + env(safe-area-inset-bottom, 0px) + 8px);') !== -1, 'phone sheet lifts above the nav');
assert.ok(phone.indexOf('max-height: calc(100vh - 64px - env(safe-area-inset-bottom, 0px) - 16px);') !== -1, 'phone sheet caps its height');
assert.ok(phone.indexOf('overflow: auto;') !== -1, 'phone sheet still scrolls');

const el = between(app, 'function flMindSheetEl()', 'function flMindSheetReturnFocus');
assert.ok(el.indexOf("setAttribute('aria-modal', 'true')") !== -1, 'sheet is a modal');
assert.ok(app.indexOf('function flMindSheetReturnFocus()') !== -1, 'focus return helper stays');
assert.ok(between(app, 'function flMindSheetClose()', 'function flMindPick').indexOf('flMindSheetReturnFocus()') !== -1, 'close returns focus');

const keys = between(app, "if (ev.key !== 'Tab') return;", 'if (flMindSheetOpen) {');
assert.ok(keys.indexOf("ev.key !== 'Tab'") !== -1, 'Tab is handled when the sheet is open');
assert.ok(keys.indexOf('querySelectorAll(\'button\')') !== -1, 'focusable buttons are read at keypress');
assert.ok(keys.indexOf('ev.shiftKey') !== -1, 'Shift+Tab wraps the other way');

assert.ok(app.indexOf('/* before (77beee8a):   color: var(--text-muted); */') !== -1, 'old chip color stays');
const chipRule = between(app, '.model-switcher-btn {', '.fl-mind-sheet {');
assert.ok(chipRule.indexOf('color: var(--text-secondary);') !== -1, 'chip text uses the secondary color');
assert.ok(chipRule.indexOf('color: var(--text-muted);') === -1 || chipRule.indexOf('before (77beee8a)') !== -1, 'muted color is only the before line');
assert.ok(/\.model-switcher-btn:hover \{[^}]*color:\s*var\(--accent\)/.test(app), 'hover stays the accent');

const pick = between(app, 'function flMindPick', 'function flMindSheetFill');
const pickLive = liveLines(pick);
assert.ok(pickLive.indexOf("if (shape !== 'v1')") !== -1, 'remember is skipped for v1');
const v1 = between(pickLive, "if (shape === 'v1')", 'var provider');
assert.ok(v1.indexOf('remember') === -1, 'the v1 branch does not call remember');
assert.ok(v1.indexOf("localStorage.setItem('fl_lmstudioHost'") !== -1, 'v1 still stores its host');
assert.ok(v1.indexOf("localStorage.setItem('fl_provider', 'lmstudio')") !== -1, 'v1 still stores its provider');
assert.ok(pick.indexOf('// before (77beee8a):   if (window.FlConnect && typeof FlConnect.remember === \'function\') {') !== -1, 'old remember-first line stays');
assert.ok(pickLive.indexOf('FlConnect.remember') !== -1, 'an ollama pick still calls remember');
assert.ok(pickLive.indexOf('FlConnect.markUserChoice') !== -1, 'pick still marks the choice');
assert.ok(pickLive.indexOf('owDismissSuggestion()') !== -1, 'a pick dismisses the offer');
assert.ok(pickLive.indexOf('FlOnboarding.dismissToast') !== -1, 'a pick dismisses the toast');
assert.ok(pickLive.indexOf('flMindSheetClose()') !== -1, 'a pick closes the sheet');
const fill = between(app, 'function flMindSheetFill', 'function flMindSheetScan');
const keyRow = between(fill, "keyRow.textContent = 'A saved key'", 'el.appendChild(keyRow)');
assert.ok(keyRow.indexOf('// before (77beee8a):   keyRow.addEventListener(\'click\', function () {') !== -1, 'old key row stays');
const keyLive = liveLines(keyRow);
assert.ok(keyLive.indexOf('flMindSheetClose()') !== -1 && keyLive.indexOf('openProviderModal') !== -1, 'a saved key closes first');

assert.ok(app.indexOf('function flMobileNavSync()') !== -1, 'phone nav sync exists');
assert.ok(between(app, 'function switchTab(tabId)', 'function flMobileNav(').indexOf('flMobileNavSync()') !== -1, 'switchTab syncs the phone nav');
assert.ok(/DOMContentLoaded[\s\S]{0,180}flMobileNavSync\(\)/.test(app), 'load syncs the phone nav');

assert.ok(app.indexOf('// before (42e70942):     if (chip && !chip.getAttribute(\'data-fl-provider-door\')) {') !== -1, 'old provider-door guard stays');
assert.ok(app.indexOf('// before (42e70942):       chip.setAttribute(\'data-fl-provider-door\', \'1\');') !== -1, 'old provider-door mark stays');
assert.ok(app.indexOf('// before (42e70942):         if (typeof window.openProviderModal === \'function\') window.openProviderModal();') !== -1, 'old chip key line stays');
const initOld = between(app, 'function init() {', '// Close on outside click').split('\n').filter(function (line) {
  return line.indexOf('// before (42e70942):') !== -1;
}).map(function (line) {
  return line.slice(line.indexOf('// before (42e70942):') + '// before (42e70942):'.length);
});
assert.ok(initOld.length >= 11, 'old init lines are each present');
var brace = 0;
var paren = 0;
var bi;
var oldJoined = initOld.join('\n');
for (bi = 0; bi < oldJoined.length; bi++) {
  var ch = oldJoined.charAt(bi);
  if (ch === '{') brace += 1;
  else if (ch === '}') brace -= 1;
  else if (ch === '(') paren += 1;
  else if (ch === ')') paren -= 1;
  assert.ok(brace >= 0 && paren >= 0, 'before (42e70942) never goes negative');
}
assert.strictEqual(brace, 0, 'before (42e70942) braces balance');
assert.strictEqual(paren, 0, 'before (42e70942) parens balance');
var modalLines = initOld.filter(function (line) { return line.indexOf('window.openProviderModal()') !== -1; });
assert.strictEqual(modalLines.length, 2, 'openProviderModal once for click and once for keydown');
assert.ok(oldJoined.indexOf("addEventListener('click', function () { if (typeof") === -1, 'no compressed openProviderModal line');
assert.ok(app.indexOf('// before (77beee8a):       if (!flMindSheetOpen) return;') !== -1, 'old escape guard stays');
assert.ok(app.indexOf('// before (77beee8a):       if (ev && ev.key === \'Escape\') flMindSheetClose();') !== -1, 'old escape close stays');
const chip = between(app, "chip.setAttribute('data-fl-mind-sheet', '1');", '// Close on outside click');
assert.ok(chip.indexOf('openProviderModal') === -1, 'the live chip does not open the provider modal');
assert.ok(chip.indexOf('flMindSheetToggle()') !== -1, 'the live chip still opens the sheet');

assert.ok(app.indexOf('id="v-gc-mind-sheet-polish-v0.1"') !== -1, 'composer order lives in this layer');
// before (28fefa17): assert.ok(app.indexOf('#tab-chat > .container > .section:has(#chatInput) { order: -1; }') !== -1, 'chat section comes before the offer');
// before (28fefa17): assert.ok(app.indexOf('#tab-chat .chat-input-row,\n#tab-chat #flChatCalmLine { order: -1; }') !== -1, 'composer comes before the transcript');
// before (e79c189f): assert.ok(app.indexOf('#tab-chat > .container > .section:has(#chatInput) { order: -1; }') !== -1, 'chat section still comes first when :has() exists');
// before (e79c189f): assert.ok(app.indexOf('#tab-chat .chat-input-row,\n  #tab-chat #flChatCalmLine { order: -1; }') !== -1, 'no-mind default still paints the composer first');
// before (e79c189f): assert.ok(app.indexOf('#tab-chat > .container:has(#aiSetupBanner[style*="none"]) .chat-container > #flChatCalmLine { order: -4; }') !== -1, 'a connected mind keeps the chip on top');
// before (e79c189f): assert.ok(app.indexOf('#tab-chat > .container:has(#aiSetupBanner[style*="none"]) .chat-container > #chatMessages { order: -2; }') !== -1, 'a connected mind paints the transcript before the composer');
// before (e79c189f): assert.ok(app.indexOf('#tab-chat > .container:has(#aiSetupBanner[style*="none"]) .chat-container > #flSnowflakeHeal { order: -1; }') !== -1, 'a connected mind paints the heal note under the composer');
assert.ok(app.indexOf('@supports selector(:has(*))') !== -1, 'order rules sit inside :has() support');
assert.ok(app.indexOf('/* before (28fefa17): #tab-chat .chat-input-row, #tab-chat #flChatCalmLine { order: -1; }') !== -1, 'old unconditional composer rule stays as a before comment');
assert.ok(app.indexOf('/* before (e79c189f): #tab-chat #flChatCalmLine { order: -1; } */') !== -1, 'the flex composer rule stays as a before comment');
assert.ok(app.indexOf('/* before (28fefa17): #tab-chat > .container:has(> #aiSetupBanner[style*="none"]) .chat-container > #flChatCalmLine { order: -4; } */') !== -1, 'Hypha direct-child flag stays as a before comment');
assert.ok(app.indexOf('#flSnowflakeHeal:has(> #flSnowflakeHealLine:empty) { display: none; }') !== -1, 'empty heal row stays hidden');
assert.ok(app.indexOf('/* before (e79c189f): #tab-chat #flChatGetNewest { flex: 0 1 auto; max-width: calc(100% - 44px); } */') !== -1, 'the overlapping header rule stays as a before comment');
assert.ok(app.indexOf('#tab-chat #flChatGetNewest { flex: 1 0 100%; }') !== -1, 'Get the newest keeps its own header row');
assert.ok(app.indexOf('bottom: calc(64px + 148px + env(safe-area-inset-bottom, 0px));') !== -1, 'a phone heal note sits just above the composer');
assert.ok(app.indexOf('  #ollamaSuggestBanner.show {\n    flex-wrap: nowrap;') !== -1, 'the offer stays one short row on a phone');
assert.ok(app.indexOf('function flChatReadingOrder()') !== -1, 'reading order is one idempotent move');
assert.ok(app.indexOf('parent.insertBefore(calm, beforeChip)') !== -1, 'the chip row sits before the transcript');
assert.ok(app.indexOf('parent.insertBefore(composer, messages.nextSibling)') !== -1, 'the composer sits after the transcript');
assert.ok(app.indexOf("section.parentNode.insertBefore(bar, section.nextSibling)") !== -1, 'the collapse bar sits where it is drawn');
assert.ok(app.indexOf('color: #7e84a0;') !== -1, 'the heal line clears 4.5 to 1');
assert.ok(app.indexOf('z-index: var(--fl-z-dialog, 10000);') !== -1, 'static dialogs use the named dialog layer');
assert.ok(snow.indexOf('// before (77beee8a): row.parentNode.insertBefore(healHost, row.nextSibling);') !== -1, 'old heal anchor stays');
assert.ok(snow.indexOf('composer.parentNode.insertBefore(healHost, composer.nextSibling)') !== -1, 'heal note follows the composer');
assert.ok(app.indexOf('#ollamaSuggestBanner.show ~ #aiSetupBanner { display: none !important; }') !== -1, 'one status slot: the offer hides the setup card');
assert.ok(app.indexOf('--fl-z-sheet: 9999;') !== -1, 'sheet z is named');
assert.ok(app.indexOf('--fl-z-nav: 9998;') !== -1, 'named nav stays at 9998');
assert.ok(app.indexOf('--fl-z-dialog: 10000;') !== -1, 'named dialogs stay at 10000');
assert.ok(app.indexOf('/* before (e79c189f): --fl-z-composer: 40; */') !== -1, 'the unused composer token stays as a before comment');
assert.ok(app.indexOf('z-index: var(--fl-z-sheet, 9999);') !== -1, 'sheet uses the named z with a number fallback');
assert.ok(app.indexOf('padding-bottom: 143px;') !== -1, 'phone transcript keeps room for the fixed composer');
assert.ok(app.indexOf('function flChatStatusSlot()') !== -1, 'status slot move stays idempotent');
assert.ok(app.indexOf('function flMindSheetYieldToDialogs()') !== -1, 'a lower dialog closes the sheet');
assert.ok(app.indexOf("'confirmOverlay'") !== -1, 'the confirm dialog is one of the lower dialogs');
assert.ok(app.indexOf("'mktDetailOverlay'") !== -1, 'the market detail overlay yields the sheet');
assert.ok(app.indexOf("'skmCreatorOverlay'") !== -1, 'the skill creator overlay yields the sheet');
assert.ok(app.indexOf('fl-tab-ctx-menu') !== -1, 'the tab menu yields the sheet');
assert.ok(app.indexOf('keepFocus: true') !== -1, 'an open dialog keeps its own focus');
assert.ok(app.indexOf("slot.id = 'flChatStatusSlot'") !== -1, 'slot keeps its id');

// Fix 3 (460e24b1 -> this head): no-mind Send on screen at 768 and 1280, suggest in reach on a phone, dialog layer, before lines.
const noMindRule = '#tab-chat > .container:not(:has(#aiSetupBanner[style*="none"])) .chat-container:not(:has(#chatMessages .chat-message:not(.system)))';
assert.ok(app.indexOf('@media (min-width: 601px) {\n    ' + noMindRule + ' {\n      display: flex;\n      flex-direction: column;') !== -1, 'no mind and nothing said: the composer paints before the empty transcript on wide screens');
assert.ok(app.indexOf(noMindRule + ' > #chatMessages { order: 1; }') !== -1, 'the empty transcript paints after the composer');
assert.ok(app.indexOf(noMindRule + ' > .chat-input-row ~ *:not(#flSnowflakeHeal) { order: 2; }') !== -1, 'the lower toggles stay below, the heal note stays under the composer');
assert.ok(app.indexOf('/* before (460e24b1): with no mind the empty transcript (about 500px) sat above the composer, so Send began at y 1243 at 1280x800 and y 1303 at 768x1024, below the fold */') !== -1, 'the old no-mind Send position stays as a before comment');
assert.ok(app.indexOf('/* before (460e24b1): .chat-container stayed display: block at every width, so #chatMessages always painted before .chat-input-row */') !== -1, 'the old block layout stays as a before comment');
assert.ok(app.indexOf('/* before (460e24b1): .rt-file-preview-overlay { z-index: 9999; } */') !== -1, 'file preview old z stays');
assert.ok(app.indexOf('/* before (460e24b1): .fl-mobile-more-sheet { z-index: 9999; } */') !== -1, 'phone More sheet old z stays');
assert.ok(app.indexOf('/* before (460e24b1): .fl-propose-modal-backdrop { z-index: 9999; } */') !== -1, 'proposal backdrop old z stays');
assert.ok(app.indexOf('div.fl-propose-modal-backdrop { z-index: var(--fl-z-dialog, 10000); }') !== -1, 'those three join the dialog layer');
assert.ok(app.indexOf('scroll-margin-bottom: calc(64px + 148px + 56px + env(safe-area-inset-bottom, 0px) + 8px);') !== -1, 'suggest actions clear the fixed composer and round buttons');
const reach = between(app, 'function flChatSuggestInReach() {', 'function flChatFoldBoot() {');
assert.ok(reach.indexOf("scrollIntoView({ block: 'nearest' })") !== -1, 'the offer scrolls into reach, nothing more');
assert.ok(!/\.click\(|owAcceptSuggestion|owDismissSuggestion|flInstallPWA|localStorage|setItem/.test(reach), 'reach never presses Yes, Dismiss or Install and writes nothing');
assert.ok(app.indexOf('try { flChatSuggestInReach(); } catch (eReachBoot) {}') !== -1, 'boot starts the reach watcher');
const oldYield = [
  "// before (e79c189f): var ids = ['confirmOverlay', 'wizardOverlay', 'corsHelpOverlay', 'supportOverlay', 'suggestOverlay', 'newConvOverlay', 'meshPublishModal', 'quickHelpOverlay', 'meshIdOnboarding', 'rtFilePreviewOverlay', 'flMobileMoreSheet', 'flProposeBackdrop'];",
  '// before (e79c189f): ids.forEach(function (id) {',
  '// before (e79c189f):   var el = document.getElementById(id);',
  '// before (e79c189f):   if (!el) return;',
  "// before (e79c189f): var shown = !el.hidden && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';",
  '// before (e79c189f): if (shown) flMindSheetClose();',
  "// before (e79c189f): if (!placed && tries < 8 && typeof setTimeout === 'function') setTimeout(tick, 40 * tries);"
];
oldYield.forEach(function (line) { assert.ok(app.indexOf(line) !== -1, 'rewritten yield/boot line is kept: ' + line.slice(0, 60)); });
assert.ok(noMindRule.indexOf('tabindex') === -1 && app.indexOf('tabindex="1"') === -1, 'no tabindex hacks');

console.log('smoke-gc-mind-sheet-polish-v0.1: PASS');
