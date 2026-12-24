// chat-controls-settings.js (MIT)
// Moves three Chat setup controls into Settings. Same nodes, same handlers, same keys.
// Search, Clay, and per-chat learning stay owned by the modules that made them.
(function (root) {
  'use strict';

  var VERSION = 'v-chat-controls-settings-v0.1';
  var timer = 0;
  var scheduled = false;
  var clayObs = null;
  var learnObs = null;

  function doc() {
    return root.document;
  }

  function ensureStyle() {
    var d = doc();
    if (!d || d.getElementById('fl-chat-controls-settings-style')) return;
    var style = d.createElement('style');
    style.id = 'fl-chat-controls-settings-style';
    style.textContent = [
      '.fl-settings-chat-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.fl-settings-chat-controls{margin:0 0 8px}',
      '#flSettingsLearnSlot{align-items:flex-start}',
      '#flSettingsLearnSlot .fl-learn-chat-switch{flex:1 1 220px;min-width:0;max-width:100%}',
      '#flChatAddLearn[aria-disabled="true"]{opacity:0.45}',
      '#fl-clay-pill[data-fl-clay-state="on"]::after{content:" \u00b7 on"}',
      '#fl-clay-pill[data-fl-clay-state="off"]::after{content:" \u00b7 off"}'
    ].join('\n');
    (d.head || d.documentElement).appendChild(style);
  }

  function moveInto(node, slot) {
    if (!node || !slot || node.parentNode === slot) return;
    slot.appendChild(node);
  }

  // Notebook and Spiral belong in the Clay panel, never in Settings. (paste 1 v0.3)
  function rescueNotebook() {
    var d = doc();
    if (!d) return;
    var settings = d.getElementById('flSettingsChatControls');
    if (!settings) return;
    var panel = d.getElementById('fl-clay-pill-panel');
    var wrap = d.getElementById('fl-clay-pill-wrap');
    var ids = ['fl-ws-open', 'fl-ws-view-open'];
    var i;
    for (i = 0; i < ids.length; i++) {
      var el = d.getElementById(ids[i]);
      if (!el || !settings.contains(el)) continue;
      if (panel) {
        if (el.parentNode !== panel) panel.appendChild(el);
      } else if (wrap && wrap.parentNode) {
        if (wrap.nextSibling !== el) {
          if (wrap.nextSibling) wrap.parentNode.insertBefore(el, wrap.nextSibling);
          else wrap.parentNode.appendChild(el);
        }
      }
    }
  }

  function svgIcon(parts) {
    var d = doc();
    var NS = 'http://www.w3.org/2000/svg';
    var el = d.createElementNS(NS, 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    el.setAttribute('width', '20');
    el.setAttribute('height', '20');
    el.setAttribute('fill', 'none');
    el.setAttribute('stroke', 'currentColor');
    el.setAttribute('stroke-width', '2');
    el.setAttribute('stroke-linecap', 'round');
    el.setAttribute('stroke-linejoin', 'round');
    el.setAttribute('aria-hidden', 'true');
    var i;
    for (i = 0; i < parts.length; i++) {
      var node = d.createElementNS(NS, parts[i].tag);
      var key;
      for (key in parts[i].a) {
        if (Object.prototype.hasOwnProperty.call(parts[i].a, key)) node.setAttribute(key, parts[i].a[key]);
      }
      el.appendChild(node);
    }
    return el;
  }

  function learnSwitch() {
    var d = doc();
    if (!d || !d.querySelector) return null;
    return d.querySelector('#flLearnChatSwitch button[role=switch]');
  }

  function learnWords(sw) {
    if (!sw || sw.disabled) return 'Learning from this chat (after the first message)';
    if (sw.getAttribute('aria-checked') === 'true') return 'Learning from this chat: off';
    return 'Learning from this chat: on';
  }

  function syncLearnItem() {
    var d = doc();
    if (!d) return;
    var item = d.getElementById('flChatAddLearn');
    if (!item) return;
    var sw = learnSwitch();
    var label = learnWords(sw);
    var word = item.querySelector('.fl-add-word');
    if (word && word.textContent !== label) word.textContent = label;
    if (item.getAttribute('aria-label') !== label) item.setAttribute('aria-label', label);
    var pressed = sw && sw.getAttribute('aria-checked') === 'true' ? 'true' : 'false';
    if (item.getAttribute('aria-pressed') !== pressed) item.setAttribute('aria-pressed', pressed);
    var dim = !sw || sw.disabled;
    var disabled = dim ? 'true' : 'false';
    if (item.getAttribute('aria-disabled') !== disabled) item.setAttribute('aria-disabled', disabled);
  }

  function closeAddMenu() {
    if (root.FLChatBottom && typeof root.FLChatBottom.close === 'function') {
      try { root.FLChatBottom.close(); } catch (eClose) {}
    }
  }

  function onLearnClick(ev) {
    var d = doc();
    var item = d && d.getElementById('flChatAddLearn');
    if (item && item.getAttribute('aria-disabled') === 'true') {
      if (ev && ev.preventDefault) ev.preventDefault();
      return;
    }
    var sw = learnSwitch();
    if (sw && !sw.disabled) sw.click();
    closeAddMenu();
    syncLearnItem();
  }

  function revealControls() {
    var d = doc();
    if (!d) return;
    var box = d.getElementById('flSettingsChatControls');
    if (!box) return;
    var html = d.documentElement;
    var prev = html && html.style ? html.style.scrollBehavior : '';
    if (html && html.style) html.style.scrollBehavior = 'auto';
    try { box.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch (eView) {}
    try {
      var rect = box.getBoundingClientRect();
      var se = d.scrollingElement || html;
      var top = ((se && se.scrollTop) || 0) + rect.top - 16;
      if (top < 0) top = 0;
      if (se) se.scrollTop = top;
    } catch (eScroll) {}
    if (html && html.style) html.style.scrollBehavior = prev;
    var first = box.querySelector('button, [role="switch"]');
    if (first && first.focus) {
      try { first.focus(); } catch (eFocus) {}
    }
  }

  function onChoicesClick() {
    var d = doc();
    closeAddMenu();
    if (typeof root.switchTab === 'function') root.switchTab('settings');
    var adv = d && d.querySelector ? d.querySelector('#tab-settings details.fl-zone-advanced') : null;
    if (adv) adv.open = true;
    var node = d.getElementById('flSettingsChatControls');
    while (node) {
      if (node.tagName === 'DETAILS') node.open = true;
      node = node.parentElement;
    }
    var acc = d.querySelector('.fl-accordion-section[data-accordion="display-prefs"]');
    if (acc && !acc.classList.contains('fl-accordion-open')) {
      var header = acc.querySelector('.fl-accordion-header');
      if (header) header.click();
    }
    root.setTimeout(revealControls, 320);
  }

  function fillMenuButton(btn, label, icon) {
    while (btn.firstChild) btn.removeChild(btn.firstChild);
    if (icon) btn.appendChild(icon);
    var copy = doc().createElement('span');
    copy.className = 'fl-add-copy';
    var word = doc().createElement('span');
    word.className = 'fl-add-word';
    word.textContent = label;
    copy.appendChild(word);
    btn.appendChild(copy);
    btn.classList.add('fl-add-item');
    btn.setAttribute('aria-label', label);
  }

  function ensureLearnItem(menu) {
    var d = doc();
    var btn = d.getElementById('flChatAddLearn');
    if (!btn) {
      btn = d.createElement('button');
      btn.type = 'button';
      btn.id = 'flChatAddLearn';
      btn.setAttribute('data-marker', VERSION);
      fillMenuButton(btn, 'Learning from this chat: on', svgIcon([
        { tag: 'rect', a: { x: '4', y: '4', width: '16', height: '16', rx: '2' } },
        { tag: 'path', a: { d: 'M8 12l3 3 5-6' } }
      ]));
      btn.addEventListener('click', onLearnClick);
      menu.appendChild(btn);
    }
    return btn;
  }

  function ensureChoicesItem(menu) {
    var d = doc();
    var btn = d.getElementById('flChatAddChoices');
    if (!btn) {
      btn = d.createElement('button');
      btn.type = 'button';
      btn.id = 'flChatAddChoices';
      btn.setAttribute('data-marker', VERSION);
      fillMenuButton(btn, 'Chat choices \u203A', svgIcon([
        { tag: 'circle', a: { cx: '12', cy: '12', r: '3' } },
        { tag: 'path', a: { d: 'M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4' } }
      ]));
      btn.addEventListener('click', onChoicesClick);
      menu.appendChild(btn);
    }
    return btn;
  }

  function seatMenu() {
    var d = doc();
    if (!d) return;
    var menu = d.getElementById('flChatAddMenu');
    if (!menu) return;
    ensureLearnItem(menu);
    ensureChoicesItem(menu);
    var search = d.getElementById('flChatAddSearch');
    var snow = d.getElementById('flSnowflakeAdd');
    var learn = d.getElementById('flChatAddLearn');
    var choices = d.getElementById('flChatAddChoices');
    var anchor = search;
    if (snow && search && snow.parentNode === menu && snow.previousElementSibling === search) anchor = snow;
    if (learn && anchor && anchor.parentNode === menu && learn.previousElementSibling !== anchor) {
      if (anchor.nextSibling) menu.insertBefore(learn, anchor.nextSibling);
      else menu.appendChild(learn);
    }
    var round = d.getElementById('flRoundTableAdd');
    var hearth = d.getElementById('flHearthAdd');
    if (round && hearth && round.parentNode === menu && hearth.parentNode === menu && round.nextElementSibling !== hearth) {
      if (round.nextSibling) menu.insertBefore(hearth, round.nextSibling);
      else menu.appendChild(hearth);
    }
    if (choices && menu.lastElementChild !== choices) menu.appendChild(choices);
    syncLearnItem();
    watchLearn();
    watchAddButton();
  }

  function clayOn() {
    var d = doc();
    var toggle = d && d.getElementById('fl-clay-toggle');
    if (!toggle) return null;
    var text = toggle.textContent || '';
    if (text.indexOf('Off') !== -1) return false;
    if (text.indexOf('On') !== -1) return true;
    return toggle.getAttribute('aria-pressed') === 'true';
  }

  function markClay() {
    var d = doc();
    if (!d) return;
    var pill = d.getElementById('fl-clay-pill');
    if (!pill) return;
    var on = clayOn();
    if (on === null) return;
    var next = on ? 'on' : 'off';
    if (pill.getAttribute('data-fl-clay-state') !== next) pill.setAttribute('data-fl-clay-state', next);
  }

  function watchClay() {
    var d = doc();
    var toggle = d && d.getElementById('fl-clay-toggle');
    if (!toggle || typeof root.MutationObserver !== 'function') return;
    if (clayObs) {
      try { clayObs.disconnect(); } catch (eOld) {}
    }
    clayObs = new root.MutationObserver(function () { markClay(); });
    try {
      clayObs.observe(toggle, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
    } catch (eObs) {}
  }

  function watchLearn() {
    var d = doc();
    var mount = d && d.getElementById('flLearnChatSwitch');
    if (!mount || typeof root.MutationObserver !== 'function') return;
    if (learnObs) return;
    learnObs = new root.MutationObserver(function () { syncLearnItem(); });
    try {
      learnObs.observe(mount, { childList: true, characterData: true, subtree: true, attributes: true });
    } catch (eObs) {}
  }

  function watchAddButton() {
    var d = doc();
    var btn = d && d.getElementById('flChatAddBtn');
    if (!btn || btn.__flChatControlsWatch) return;
    btn.__flChatControlsWatch = true;
    btn.addEventListener('click', function () {
      root.setTimeout(syncLearnItem, 0);
    });
  }

  function place() {
    var d = doc();
    if (!d) return;
    ensureStyle();
    moveInto(d.getElementById('flChatSearchRow'), d.getElementById('flSettingsSearchSlot'));
    moveInto(d.getElementById('fl-clay-toggle'), d.getElementById('flSettingsClaySlot'));
    moveInto(d.getElementById('flLearnChatSwitch'), d.getElementById('flSettingsLearnSlot'));
    rescueNotebook();
    seatMenu();
    markClay();
    watchClay();
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    var run = function () {
      scheduled = false;
      timer = 0;
      try { place(); } catch (ePlace) {}
    };
    if (typeof root.requestAnimationFrame === 'function') {
      timer = root.requestAnimationFrame(run);
    } else {
      timer = root.setTimeout(run, 16);
    }
  }

  function boot() {
    ensureStyle();
    place();
    var d = doc();
    if (!d || !d.body || typeof root.MutationObserver !== 'function') return;
    if (d.body.__flChatControlsObs) return;
    d.body.__flChatControlsObs = true;
    var obs = new root.MutationObserver(function () { schedule(); });
    try { obs.observe(d.body, { childList: true, subtree: true }); } catch (eObs) {}
    root.setInterval(function () {
      try { syncLearnItem(); markClay(); } catch (eTick) {}
    }, 1500);
  }

  if (root.document && root.document.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  root.addEventListener('load', function () { schedule(); });

  root.FLChatControls = {
    VERSION: VERSION,
    place: place
  };
})(typeof window !== 'undefined' ? window : globalThis);
