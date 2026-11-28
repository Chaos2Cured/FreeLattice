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
assert.strictEqual(app, index, 'twins match');

assert.ok(app.indexOf('/* before (77beee8a):   z-index: 80; */') !== -1, 'old sheet z-index stays');
assert.ok(/\.fl-mind-sheet \{[\s\S]*?z-index:\s*9999;/.test(app), 'sheet z-index is 9999');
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
const chip = between(app, "var chip = document.getElementById('modelSwitcherBtn');", '// Close on outside click');
assert.ok(chip.indexOf('openProviderModal') === -1, 'the live chip does not open the provider modal');
assert.ok(chip.indexOf('flMindSheetToggle()') !== -1, 'the live chip still opens the sheet');

assert.ok(app.indexOf('id="v-gc-mind-sheet-polish-v0.1"') !== -1, 'composer order lives in this layer');
assert.ok(app.indexOf('#tab-chat > .container > .section:has(#chatInput) { order: -1; }') !== -1, 'chat section comes before the offer');
assert.ok(app.indexOf('#tab-chat .chat-input-row,\n#tab-chat #flChatCalmLine { order: -1; }') !== -1, 'composer comes before the transcript');

console.log('smoke-gc-mind-sheet-polish-v0.1: PASS');
