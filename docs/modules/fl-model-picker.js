// fl-model-picker.js
// v-model-picker-everywhere-v0.1
// One picker from every label that names the mind in use.
// Choices go through flMindPick and ModelSwitcher.selectCloud.
// The previous mind lives in memory only. This file writes no storage key.
(function (root) {
  'use strict';
  if (root.FlModelPicker) return;

  var LABELS = [
    '#chatTitleModel',
    '#statusText',
    '#ollamaStatusBadge',
    '#flProviderStatus .flps-inner',
    '#settingsStatusText',
    '.fl-accordion-section[data-accordion="ai-provider"] .fl-accordion-summary',
    '.fl-accordion-section[data-accordion="ollama-setup"] .fl-accordion-summary',
    '#cvModelStatus'
  ];

  var LOOP = /^http:\/\/(127\.0\.0\.1|\[::1\]):\d+$/;
  var OLLAMA_NAME = /^[a-z0-9][a-z0-9._\/-]{0,80}(:[A-Za-z0-9._-]{1,40})?$/i;
  var HF_NAME = /^hf\.co\/([A-Za-z0-9][A-Za-z0-9._-]{0,95})\/([A-Za-z0-9][A-Za-z0-9._-]{0,95})(:[A-Za-z0-9._-]{1,40})?$/;
  var LOCAL_LINE = 'Local-only is on. Nothing is searched or downloaded from the internet.';
  var BLOCKED_LINE = 'This door is on. This site cannot read it yet. Allow this site in that program, then scan again.';

  var previous = null;
  var openerEl = null;
  var getOpener = null;
  var attached = false;
  var userMoved = false;
  var deepOpened = false;
  var sheetWatch = null;
  var pulling = false;
  var pullAbort = null;
  var liveTags = null;
  var sheetListened = false;

  function later(fn) {
    if (typeof queueMicrotask === 'function') queueMicrotask(fn);
    else setTimeout(fn, 0);
  }

  function localOnly() {
    try { return root.localStorage.getItem('fl_localOnly') === '1'; }
    catch (e) { return false; }
  }

  function readHost(key) {
    try { return root.localStorage.getItem(key); }
    catch (e2) { return null; }
  }

  function pageState() {
    if (typeof state === 'undefined' || !state) return null;
    return state;
  }

  function providers() {
    if (typeof PROVIDERS === 'undefined' || !PROVIDERS) return null;
    return PROVIDERS;
  }

  function modelSwitcher() {
    if (typeof ModelSwitcher === 'undefined' || !ModelSwitcher) return null;
    return ModelSwitcher;
  }

  function browseModels() {
    if (typeof BrowseModels === 'undefined' || !BrowseModels) return null;
    return BrowseModels;
  }

  function activeGet() {
    var api = null;
    if (typeof FLActiveModel !== 'undefined' && FLActiveModel) api = FLActiveModel;
    else if (root.FLActiveModel) api = root.FLActiveModel;
    if (!api || typeof api.get !== 'function') return null;
    try { return api.get(); }
    catch (e) { return null; }
  }

  function providerName(key) {
    var all = providers();
    if (key && all && all[key] && all[key].name) return String(all[key].name);
    if (key === 'ollama') return 'Ollama';
    if (key === 'lmstudio') return 'LM Studio';
    return key ? String(key) : 'Ollama';
  }

  function cloudLabel(st) {
    var all = providers();
    var models = st && all && all[st.provider] && all[st.provider].models;
    if (models && st.model && models[st.model]) return String(models[st.model]);
    return st && st.model ? String(st.model) : '';
  }

  function nowLine() {
    // before (68c4ccda): return providerName(st.provider || 'ollama') + ', ' + model + ', on this computer';
    // before (68c4ccda): return providerName(st.provider) + ', ' + (mid || 'a model') + ', your saved key';
    if (typeof window !== 'undefined' && window.FlMindName && typeof window.FlMindName.current === 'function') {
      var stNamed = pageState();
      if (stNamed && stNamed.meshInference) return 'Mesh peer';
      var cur = null;
      try { cur = window.FlMindName.current(); } catch (eNow) { cur = null; }
      if (!cur || cur.kind === 'none' || !cur.label) return 'No mind connected yet';
      if (cur.kind === 'local') {
        if (!cur.model) return 'No mind connected yet';
        return cur.provider + ', ' + cur.model + ', on this computer';
      }
      if (cur.kind === 'cloud') return cur.provider + ', ' + (cur.model || 'a model') + ', your saved key';
      if (cur.kind === 'mesh') return 'Mesh peer';
      if (cur.kind === 'browser') return cur.label;
      return 'No mind connected yet';
    }
    var st = pageState();
    if (!st) return 'No mind connected yet';
    if (st.meshInference) return 'Mesh peer';
    var active = activeGet();
    if (st.isLocal) {
      var model = st.ollamaModel || (active && active.model) || '';
      if (!model) return 'No mind connected yet';
      return providerName(st.provider || 'ollama') + ', ' + model + ', on this computer';
    }
    if (st.apiKey) {
      var mid = cloudLabel(st);
      return providerName(st.provider) + ', ' + (mid || 'a model') + ', your saved key';
    }
    return 'No mind connected yet';
  }

  function hostParts(host) {
    if (!host) return null;
    var m = String(host).match(/^(127\.0\.0\.1|\[::1\]):(\d+)$/);
    if (!m) return null;
    return { base: 'http://' + host, port: parseInt(m[2], 10) };
  }

  function snapshotMind() {
    var st = pageState();
    if (!st || st.meshInference) return null;
    if (st.isLocal && st.ollamaModel) {
      var shape = st.provider === 'lmstudio' ? 'v1' : 'tags';
      var host = readHost(shape === 'v1' ? 'fl_lmstudioHost' : 'fl_ollamaHost');
      var parts = hostParts(host);
      if (!parts) return null;
      return {
        kind: 'local',
        port: parts.port,
        name: String(st.ollamaModel),
        shape: shape,
        base: parts.base,
        label: String(st.ollamaModel)
      };
    }
    if (st.apiKey && !st.isLocal && st.model) {
      var label = cloudLabel(st) || String(st.model);
      return { kind: 'cloud', key: String(st.model), label: label };
    }
    return null;
  }

  function sameMind(a, b) {
    if (!a && !b) return true;
    if (!a || !b) return false;
    if (a.kind !== b.kind) return false;
    if (a.kind === 'local') {
      return a.port === b.port && a.name === b.name && a.shape === b.shape && a.base === b.base;
    }
    return a.key === b.key;
  }

  function refreshLabels() {
    if (typeof updateStatus === 'function') {
      try { updateStatus(); } catch (e1) {}
    }
    var ms = modelSwitcher();
    if (ms && typeof ms.refresh === 'function') {
      try { ms.refresh(); } catch (e2) {}
    }
    var router = null;
    if (typeof InferenceRouter !== 'undefined' && InferenceRouter) router = InferenceRouter;
    else if (root.InferenceRouter) router = root.InferenceRouter;
    if (router && typeof router.setStatus === 'function') {
      try {
        var who = (typeof router.activeProvider === 'function') ? router.activeProvider() : null;
        router.setStatus(who, null);
      } catch (e3) {}
    }
  }

  function paintBack() {
    var text = previous ? ('Back to ' + previous.label) : '';
    var show = !!previous;
    var chat = document.getElementById('flModelPickerBack');
    if (chat) {
      chat.hidden = !show;
      chat.textContent = text;
    }
    if (!document.querySelectorAll) return;
    var nodes = document.querySelectorAll('.fl-model-picker-back');
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i] === chat) continue;
      nodes[i].hidden = !show;
      nodes[i].textContent = text;
    }
  }

  function finishSwitch(beforeSnap) {
    refreshLabels();
    var now = snapshotMind();
    if (!beforeSnap || sameMind(beforeSnap, now)) previous = null;
    else previous = beforeSnap;
    paintBack();
  }

  function runBack() {
    if (!previous) return;
    var target = previous;
    var before = snapshotMind();
    if (target.kind === 'local' && typeof root.flMindPick === 'function') {
      root.flMindPick(target.port, target.name, target.shape, target.base);
    } else if (target.kind === 'cloud') {
      var ms = modelSwitcher();
      if (ms && typeof ms.selectCloud === 'function') ms.selectCloud(target.key);
    }
    finishSwitch(before);
  }

  function ensureBackButton() {
    if (!document.getElementById || document.getElementById('flModelPickerBack')) return;
    var title = document.getElementById('chatTitleModel');
    if (!title || !title.parentNode) return;
    var btn = document.createElement('button');
    btn.id = 'flModelPickerBack';
    btn.type = 'button';
    btn.className = 'fl-model-picker-back';
    btn.hidden = true;
    btn.textContent = '';
    btn.addEventListener('click', function () { runBack(); });
    if (title.nextSibling) title.parentNode.insertBefore(btn, title.nextSibling);
    else title.parentNode.appendChild(btn);
  }

  function injectStyle() {
    if (!document.getElementById || document.getElementById('fl-model-picker-styles')) return;
    var head = document.head || document.getElementsByTagName('head')[0];
    if (!head) return;
    var st = document.createElement('style');
    st.id = 'fl-model-picker-styles';
    st.textContent = ''
      + '.fl-model-label{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px;}'
      + '.fl-model-label:focus-visible{outline:2px solid var(--accent,#e8b019);outline-offset:2px;}'
      + '#chatTitleModel.fl-model-label,#ollamaStatusBadge.fl-model-label,#settingsStatusText.fl-model-label,#cvModelStatus.fl-model-label,.fl-accordion-summary.fl-model-label{min-height:44px;display:inline-flex;align-items:center;box-sizing:border-box;}'
      + '#statusText.fl-model-label{cursor:pointer;min-height:44px;display:inline-flex;align-items:center;padding-top:10px;padding-bottom:10px;box-sizing:border-box;}'
      + '.fl-model-picker-back{min-height:44px;min-width:44px;margin-left:8px;padding:8px 12px;box-sizing:border-box;}'
      + '.fl-model-get{overflow:auto;max-height:85vh;}';
    head.appendChild(st);
  }

  function addClass(el, name) {
    if (!el) return;
    if (el.classList) { el.classList.add(name); return; }
    var cur = el.className ? String(el.className) : '';
    if ((' ' + cur + ' ').indexOf(' ' + name + ' ') === -1) el.className = (cur + ' ' + name).replace(/^\s+/, '');
  }

  function markLabel(el, full) {
    if (!el) return;
    addClass(el, 'fl-model-label');
    el.setAttribute('title', 'Tap to change the mind');
    if (!full) return;
    el.setAttribute('role', 'button');
    if (el.getAttribute('tabindex') == null) el.setAttribute('tabindex', '0');
    el.setAttribute('aria-haspopup', 'dialog');
  }

  function decorate() {
    if (!document.getElementById) return;
    markLabel(document.getElementById('chatTitleModel'), true);
    markLabel(document.getElementById('statusText'), false);
    markLabel(document.getElementById('ollamaStatusBadge'), true);
    markLabel(document.getElementById('settingsStatusText'), true);
    markLabel(document.getElementById('cvModelStatus'), true);
    var bar = document.querySelector ? document.querySelector('#flProviderStatus .flps-inner') : null;
    if (bar) addClass(bar, 'fl-model-label');
    if (!document.querySelectorAll) return;
    var sums = document.querySelectorAll('.fl-accordion-section[data-accordion="ai-provider"] .fl-accordion-summary, .fl-accordion-section[data-accordion="ollama-setup"] .fl-accordion-summary');
    var i;
    for (i = 0; i < sums.length; i++) markLabel(sums[i], true);
  }

  function sheetShown() {
    var sheet = document.getElementById('flMindSheet');
    if (!sheet) return false;
    if (sheet.hidden === true) return false;
    if (sheet.hasAttribute && sheet.hasAttribute('hidden')) return false;
    return sheet.hidden === false;
  }

  function stillThere(el) {
    if (!el) return false;
    if (document.contains) return document.contains(el);
    return !!el.parentNode;
  }

  function canFocus(el) {
    if (!el || typeof el.focus !== 'function') return false;
    var tag = String(el.tagName || '').toLowerCase();
    if (tag === 'button' || tag === 'a' || tag === 'input') return true;
    var ti = el.getAttribute ? el.getAttribute('tabindex') : null;
    return ti !== null && String(ti) !== '-1';
  }

  function watchSheet(opener) {
    var sheet = document.getElementById('flMindSheet');
    if (!sheet || typeof MutationObserver === 'undefined') return;
    if (sheetWatch) {
      try { sheetWatch.disconnect(); } catch (e) {}
      sheetWatch = null;
    }
    sheetWatch = new MutationObserver(function () {
      var hidden = sheet.hidden === true || (sheet.hasAttribute && sheet.hasAttribute('hidden'));
      if (!hidden) return;
      try { sheetWatch.disconnect(); } catch (e2) {}
      sheetWatch = null;
      if (stillThere(opener) && canFocus(opener)) {
        try { opener.focus(); } catch (e3) {}
      }
    });
    sheetWatch.observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
  }

  function open(opts) {
    opts = opts || {};
    if (sheetShown()) return;
    openerEl = opts.opener || null;
    if (typeof root.flMindSheetToggle === 'function') {
      try { root.flMindSheetToggle(); } catch (e) {}
    }
    watchSheet(openerEl);
    decorate();
  }

  function idleStatus(el) {
    if (!el) return false;
    var act = el.getAttribute ? el.getAttribute('data-fl-chat-activity') : null;
    if (act && act !== 'idle') return false;
    var st = pageState();
    if (st && st.isStreaming) return false;
    return true;
  }

  function hitFromEvent(ev) {
    var t = ev && ev.target;
    if (!t || !t.closest) return null;
    if (t.closest('#flProviderStatus .flps-inner')) return null;
    var title = t.closest('#chatTitleModel');
    if (title) return { el: title, from: 'title' };
    var badge = t.closest('#ollamaStatusBadge');
    if (badge) return { el: badge, from: 'badge' };
    var settings = t.closest('#settingsStatusText');
    if (settings) return { el: settings, from: 'settings' };
    var summary = t.closest('.fl-accordion-section[data-accordion="ai-provider"] .fl-accordion-summary');
    if (!summary) summary = t.closest('.fl-accordion-section[data-accordion="ollama-setup"] .fl-accordion-summary');
    if (summary) return { el: summary, from: 'summary', stop: true };
    var chalk = t.closest('#cvModelStatus');
    if (chalk) {
      if (t.closest('a')) return null;
      return { el: chalk, from: 'chalkboard' };
    }
    var status = t.closest('#statusText');
    if (status) {
      if (!idleStatus(status)) return null;
      return { el: status, from: 'status' };
    }
    return null;
  }

  function onDocClick(ev) {
    var hit = hitFromEvent(ev);
    if (!hit) return;
    if (hit.stop) {
      if (ev.stopPropagation) ev.stopPropagation();
      if (ev.preventDefault) ev.preventDefault();
    }
    open({ from: hit.from, opener: hit.el });
  }

  function onDocKey(ev) {
    if (!ev || (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'Spacebar')) return;
    var hit = hitFromEvent(ev);
    if (!hit) return;
    if (ev.key === ' ' || ev.key === 'Spacebar') {
      if (ev.preventDefault) ev.preventDefault();
    }
    if (hit.stop && ev.stopPropagation) ev.stopPropagation();
    open({ from: hit.from, opener: hit.el });
  }

  function armDeepLink() {
    if (!root.location || root.location.hash !== '#pick-mind') return;
    function moved() { userMoved = true; }
    document.addEventListener('pointerdown', moved, true);
    document.addEventListener('keydown', moved, true);
    function tryOpen() {
      if (userMoved || deepOpened) return;
      if (!root.location || root.location.hash !== '#pick-mind') return;
      deepOpened = true;
      if (typeof switchTab === 'function') {
        try { switchTab('chat'); } catch (eTab) {}
      } else if (typeof root.switchTab === 'function') {
        try { root.switchTab('chat'); } catch (eTab2) {}
      }
      open({ from: 'link', opener: null });
      try {
        if (root.history && typeof root.history.replaceState === 'function') {
          var path = (root.location.pathname || '') + (root.location.search || '');
          root.history.replaceState(null, '', path);
        }
      } catch (eHist) {}
    }
    setTimeout(tryOpen, 600);
    setTimeout(tryOpen, 1200);
    setTimeout(tryOpen, 2500);
  }

  function onSheetCapture(ev) {
    var t = ev && ev.target;
    if (!t || !t.closest) return;
    var btn = t.closest('button');
    if (!btn) return;
    if (btn.getAttribute && btn.getAttribute('data-fl-picker')) return;
    var text = btn.textContent || '';
    if (text === 'Close' || text === 'Scan again' || text === 'A saved key' || text === 'Get another model') return;
    var before = snapshotMind();
    later(function () {
      var now = snapshotMind();
      if (!sameMind(before, now)) finishSwitch(before);
    });
  }

  function capitalKey(key) {
    key = String(key || '');
    if (!key) return key;
    return key.charAt(0).toUpperCase() + key.slice(1);
  }

  function decorateSheet(sheetEl) {
    if (!sheetEl || !pageState()) return;
    var firstP = sheetEl.querySelector ? sheetEl.querySelector('p') : null;
    var now = document.createElement('p');
    now.textContent = 'Right now: ' + nowLine();
    if (firstP && firstP.nextSibling) sheetEl.insertBefore(now, firstP.nextSibling);
    else if (firstP) sheetEl.appendChild(now);
    else sheetEl.insertBefore(now, sheetEl.firstChild);
    if (previous) {
      var back = document.createElement('button');
      back.type = 'button';
      back.className = 'fl-model-picker-back';
      back.setAttribute('data-fl-picker', 'back');
      back.textContent = 'Back to ' + previous.label;
      back.addEventListener('click', function () { runBack(); });
      if (now.nextSibling) sheetEl.insertBefore(back, now.nextSibling);
      else sheetEl.appendChild(back);
    }
    var st = pageState();
    var all = providers();
    var models = st && !st.isLocal && st.apiKey && all && all[st.provider] && all[st.provider].models;
    var keys = [];
    if (models) {
      var k;
      for (k in models) {
        if (Object.prototype.hasOwnProperty.call(models, k)) keys.push(k);
      }
    }
    if (keys.length > 1) {
      var heading = document.createElement('p');
      heading.textContent = 'Other models on your saved key';
      sheetEl.appendChild(heading);
      var i;
      for (i = 0; i < keys.length; i++) {
        (function (key) {
          var row = document.createElement('button');
          row.type = 'button';
          row.setAttribute('data-fl-picker', 'cloud');
          row.textContent = capitalKey(key);
          if (String(st.model) === String(key)) row.setAttribute('aria-pressed', 'true');
          else row.setAttribute('aria-pressed', 'false');
          row.addEventListener('click', function () {
            var before = snapshotMind();
            var ms = modelSwitcher();
            if (ms && typeof ms.selectCloud === 'function') ms.selectCloud(key);
            finishSwitch(before);
            if (typeof root.flMindSheetClose === 'function') {
              try { root.flMindSheetClose(); } catch (eClose) {}
            }
          });
          sheetEl.appendChild(row);
        })(keys[i]);
      }
    }
    var getBtn = document.createElement('button');
    getBtn.type = 'button';
    getBtn.setAttribute('data-fl-picker', 'get');
    getBtn.textContent = 'Get another model';
    getBtn.addEventListener('click', function () { openGet(getBtn); });
    sheetEl.appendChild(getBtn);
    if (!sheetEl.getAttribute('data-fl-picker-listen')) {
      sheetEl.setAttribute('data-fl-picker-listen', '1');
      sheetEl.addEventListener('click', onSheetCapture, true);
      sheetListened = true;
    }
  }

  function getDialog() {
    return document.getElementById ? document.getElementById('flModelGet') : null;
  }

  function setGetStatus(text) {
    var dlg = getDialog();
    if (!dlg || !dlg.querySelector) return;
    var line = dlg.querySelector('[data-fl-get-status]');
    if (line) line.textContent = text;
  }

  function setProgress(text, show) {
    var dlg = getDialog();
    if (!dlg || !dlg.querySelector) return;
    var line = dlg.querySelector('[data-fl-get-progress]');
    var stop = dlg.querySelector('[data-fl-picker="stop"]');
    if (line) {
      line.hidden = !show;
      line.textContent = text || '';
    }
    if (stop) stop.hidden = !show;
  }

  function eachPickerButton(kind, fn) {
    var dlg = getDialog();
    if (!dlg || !dlg.querySelectorAll) return;
    var nodes = dlg.querySelectorAll('button[data-fl-picker="' + kind + '"]');
    var i;
    for (i = 0; i < nodes.length; i++) fn(nodes[i]);
  }

  function downloadsAllowed() {
    if (localOnly()) return false;
    if (!liveTags || liveTags.blocked) return false;
    if (!liveTags.base || !LOOP.test(String(liveTags.base).replace(/\/+$/, ''))) return false;
    return true;
  }

  function syncDownloadButtons() {
    var allow = downloadsAllowed() && !pulling;
    eachPickerButton('download', function (btn) {
      btn.disabled = !allow;
      if (localOnly()) btn.setAttribute('title', LOCAL_LINE);
    });
  }

  function parseName(s) {
    if (s == null) return { ok: false, why: 'Type a model name.' };
    s = String(s);
    if (!s) return { ok: false, why: 'Type a model name.' };
    if (s.length > 120) return { ok: false, why: 'That name is too long.' };
    if (/\s/.test(s)) return { ok: false, why: 'A model name has no spaces.' };
    if (s.indexOf('://') !== -1) return { ok: false, why: 'Paste a name, not a web address.' };
    if (s.indexOf('..') !== -1) return { ok: false, why: 'That name is not a model.' };
    if (s.charAt(0) === '/' || s.charAt(0) === '-') return { ok: false, why: 'That name is not a model.' };
    if (/[\u0000-\u001f\u007f]/.test(s)) return { ok: false, why: 'That name is not a model.' };
    if (OLLAMA_NAME.test(s) || HF_NAME.test(s)) return { ok: true, name: s };
    return { ok: false, why: 'That name is not a model Ollama can pull.' };
  }

  function installedNames() {
    var out = [];
    var raw = (liveTags && liveTags.models) || [];
    var i;
    for (i = 0; i < raw.length; i++) {
      var im = raw[i];
      if (im && typeof im === 'object') out.push(String(im.name || im.model || ''));
      else out.push(String(im || ''));
    }
    return out;
  }

  function isInstalled(pullName, idName) {
    var names = installedNames();
    var pullLower = String(pullName || '').toLowerCase();
    var idLower = String(idName || pullName || '').toLowerCase();
    var i;
    for (i = 0; i < names.length; i++) {
      var imName = names[i].toLowerCase();
      if (!imName) continue;
      if (imName === pullLower || imName.split(':')[0] === pullLower.split(':')[0]) return true;
      if (imName === idLower || imName.split(':')[0] === idLower.split(':')[0]) return true;
    }
    return false;
  }

  function tagsFrom(result) {
    var groups = (result && result.groups) || [];
    var i;
    for (i = 0; i < groups.length; i++) {
      if (groups[i] && groups[i].shape === 'tags') return groups[i];
    }
    return null;
  }

  function focusEl(el) {
    if (el && el.focus) {
      try { el.focus(); } catch (e) {}
    }
  }

  function popularList() {
    var bm = browseModels();
    var raw = (bm && typeof bm.popular === 'function') ? bm.popular() : [];
    var seen = {};
    var out = [];
    var i;
    for (i = 0; i < raw.length; i++) {
      var m = raw[i];
      if (!m || !m.pullName || seen[m.pullName]) continue;
      seen[m.pullName] = true;
      out.push(m);
    }
    return out;
  }

  function useInstalled(name) {
    if (!liveTags) return;
    var before = snapshotMind();
    if (typeof root.flMindPick === 'function') {
      root.flMindPick(liveTags.port, name, 'tags', liveTags.base);
    }
    finishSwitch(before);
    closeGet();
  }

  function notePull(name, data, flags) {
    if (!data) return;
    if (data.error) flags.errorText = String(data.error);
    if (data.status === 'success') flags.success = true;
    if (data.total && data.completed) {
      var pct = Math.round((data.completed / data.total) * 100);
      if (pct >= 100) flags.full = true;
      var dlMB = (data.completed / (1024 * 1024)).toFixed(0);
      var totalMB = (data.total / (1024 * 1024)).toFixed(0);
      setProgress('Downloading ' + name + '... ' + pct + '% (' + dlMB + '/' + totalMB + ' MB)', true);
    } else if (data.status && data.status !== 'success') {
      setProgress('Downloading ' + name + '... ' + data.status, true);
    }
  }

  function readPull(resp, name) {
    var flags = { success: false, full: false, errorText: '' };
    var reader = resp.body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';
    function take(line) {
      if (!line || !String(line).trim()) return;
      try { notePull(name, JSON.parse(line), flags); } catch (pe) {}
    }
    function pump() {
      return reader.read().then(function (chunk) {
        if (chunk.done) {
          if (buffer && String(buffer).trim()) take(buffer);
          return flags;
        }
        buffer += decoder.decode(chunk.value, { stream: true });
        var lines = buffer.split('\n');
        buffer = lines.pop();
        var i;
        for (i = 0; i < lines.length; i++) take(lines[i]);
        return pump();
      });
    }
    return pump();
  }

  function failPull(name, kind, detail) {
    pulling = false;
    pullAbort = null;
    setProgress('', false);
    syncDownloadButtons();
    var line;
    if (kind === 'stop') line = 'Stopped. Nothing was switched.';
    else if (kind === 'down') line = 'Ollama stopped answering.';
    else line = 'Download failed. Nothing was switched.';
    if (detail) {
      line = detail;
      if (String(name).indexOf('hf.co/') === 0) line += ' This repo may not have a file Ollama can run.';
    }
    setGetStatus(line);
  }

  function succeedPull(name) {
    pulling = false;
    pullAbort = null;
    setProgress('', false);
    var before = snapshotMind();
    if (liveTags && typeof root.flMindPick === 'function') {
      root.flMindPick(liveTags.port, name, 'tags', liveTags.base);
    }
    finishSwitch(before);
    closeGet();
  }

  function startPull(name) {
    if (localOnly()) {
      setGetStatus(LOCAL_LINE);
      return;
    }
    if (pulling) return;
    var parsed = parseName(name);
    if (!parsed.ok) {
      setGetStatus(parsed.why);
      return;
    }
    name = parsed.name;
    if (!liveTags || liveTags.blocked || !liveTags.base) {
      setGetStatus('Ollama was not found on this computer. Start Ollama, then tap Look again.');
      return;
    }
    var base = String(liveTags.base).replace(/\/+$/, '');
    if (!LOOP.test(base)) return;
    pulling = true;
    syncDownloadButtons();
    setProgress('Downloading ' + name + '...', true);
    pullAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var opts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, stream: true })
    };
    if (pullAbort) opts.signal = pullAbort.signal;
    var asked = name;
    fetch(base + '/api/pull', opts).then(function (resp) {
      if (!resp || !resp.ok) {
        var errText = '';
        if (resp && resp.text) {
          return resp.text().then(function (t) {
            failPull(asked, 'http', t ? String(t) : '');
          }, function () { failPull(asked, 'http', ''); });
        }
        failPull(asked, 'http', errText);
        return;
      }
      if (!resp.body || !resp.body.getReader) {
        failPull(asked, 'http', '');
        return;
      }
      return readPull(resp, asked).then(function (flags) {
        if (flags && flags.success || flags && flags.full) succeedPull(asked);
        else if (flags && flags.errorText) failPull(asked, 'error', flags.errorText);
        else failPull(asked, 'http', '');
      });
    }).catch(function (err) {
      if (err && err.name === 'AbortError') failPull(asked, 'stop', '');
      else failPull(asked, 'down', '');
    });
  }

  function searchHF(q) {
    if (localOnly()) {
      setGetStatus(LOCAL_LINE);
      return;
    }
    q = String(q || '').trim();
    if (!q) {
      setGetStatus('Type a word to search.');
      return;
    }
    var url = 'https://huggingface.co/api/models?search=' + encodeURIComponent(q) + '&filter=gguf&sort=downloads&direction=-1&limit=12';
    var signal = (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(8000) : undefined;
    var req = { signal: signal };
    fetch(url, req).then(function (resp) {
      if (!resp || !resp.ok) throw new Error('bad');
      return resp.json();
    }).then(function (data) {
      var rows = data || [];
      if (rows.models) rows = rows.models;
      renderHF(rows);
    }).catch(function () {
      setGetStatus('Could not reach Hugging Face from this page.');
    });
  }

  function renderHF(rows) {
    var dlg = getDialog();
    if (!dlg || !dlg.querySelector) return;
    var box = dlg.querySelector('[data-fl-hf-rows]');
    if (!box) return;
    while (box.firstChild) box.removeChild(box.firstChild);
    if (!rows || !rows.length) {
      var empty = document.createElement('p');
      empty.textContent = 'No match. Try another word.';
      box.appendChild(empty);
      return;
    }
    var n = rows.length > 12 ? 12 : rows.length;
    var i;
    for (i = 0; i < n; i++) {
      (function (row) {
        var id = String(row && row.id || '');
        var wrap = document.createElement('div');
        var idEl = document.createElement('p');
        idEl.textContent = id;
        var count = document.createElement('p');
        count.textContent = String(row && row.downloads != null ? row.downloads : '');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-fl-picker', 'download');
        btn.textContent = 'Download and use';
        btn.disabled = !downloadsAllowed() || pulling;
        btn.addEventListener('click', function () {
          var full = 'hf.co/' + id;
          var parsed = parseName(full);
          if (!parsed.ok) { setGetStatus(parsed.why); return; }
          startPull(parsed.name);
        });
        wrap.appendChild(idEl);
        wrap.appendChild(count);
        wrap.appendChild(btn);
        box.appendChild(wrap);
      })(rows[i]);
    }
  }

  function fillPopular(host) {
    while (host.firstChild) host.removeChild(host.firstChild);
    var title = document.createElement('p');
    title.textContent = 'Popular';
    host.appendChild(title);
    var list = popularList();
    var firstBtn = null;
    var i;
    for (i = 0; i < list.length; i++) {
      (function (m) {
        var row = document.createElement('div');
        var nameEl = document.createElement('p');
        nameEl.textContent = String(m.name || m.pullName);
        var meta = document.createElement('p');
        var bits = [];
        if (m.tag) bits.push(String(m.tag));
        if (m.size) bits.push(String(m.size));
        if (m.ram) bits.push(String(m.ram) + ' RAM');
        meta.textContent = bits.join(', ');
        var have = isInstalled(m.pullName, m.id);
        var btn = document.createElement('button');
        btn.type = 'button';
        if (have) {
          btn.setAttribute('data-fl-picker', 'use');
          btn.textContent = 'Use it';
          btn.addEventListener('click', function () { useInstalled(String(m.pullName)); });
        } else {
          btn.setAttribute('data-fl-picker', 'download');
          btn.textContent = 'Download and use';
          btn.disabled = !downloadsAllowed();
          if (localOnly()) btn.setAttribute('title', LOCAL_LINE);
          btn.addEventListener('click', function () { startPull(String(m.pullName)); });
        }
        if (!firstBtn) firstBtn = btn;
        row.appendChild(nameEl);
        row.appendChild(meta);
        row.appendChild(btn);
        host.appendChild(row);
      })(list[i]);
    }
    return firstBtn;
  }

  function applyScan(result, popularHost) {
    liveTags = tagsFrom(result);
    var firstBtn = fillPopular(popularHost);
    if (!liveTags) {
      setGetStatus('Ollama was not found on this computer. Start Ollama, then tap Look again.');
    } else if (liveTags.blocked) {
      setGetStatus(BLOCKED_LINE);
    } else {
      setGetStatus('Ollama found on this computer.');
      if (firstBtn) focusEl(firstBtn);
    }
    if (localOnly()) setGetStatus(LOCAL_LINE);
    syncDownloadButtons();
  }

  function runScan(popularHost) {
    setGetStatus('Looking on this computer...');
    var scan = (root.FlConnect && typeof root.FlConnect.scanLocalDoors === 'function')
      ? root.FlConnect.scanLocalDoors({ timeoutMs: 700 })
      : Promise.resolve({ groups: [] });
    Promise.resolve(scan).then(function (result) {
      applyScan(result, popularHost);
    }, function () {
      applyScan(null, popularHost);
    });
  }

  function makeField(label, max, placeholder) {
    var input = document.createElement('input');
    input.type = 'text';
    input.maxLength = max;
    input.setAttribute('maxlength', String(max));
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('aria-label', label);
    if (placeholder) input.setAttribute('placeholder', placeholder);
    return input;
  }

  function fillGet(dlg) {
    while (dlg.firstChild) dlg.removeChild(dlg.firstChild);
    liveTags = null;
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', function () { closeGet(); });
    dlg.appendChild(closeBtn);
    var h = document.createElement('p');
    h.textContent = 'Get another model';
    dlg.appendChild(h);
    var sub = document.createElement('p');
    sub.textContent = 'Nothing downloads until you tap Download. Ollama saves the model on this computer.';
    dlg.appendChild(sub);
    var status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('data-fl-get-status', '1');
    dlg.appendChild(status);
    var popularHost = document.createElement('div');
    popularHost.setAttribute('data-fl-popular', '1');
    dlg.appendChild(popularHost);
    var look = document.createElement('button');
    look.type = 'button';
    look.textContent = 'Look again';
    look.addEventListener('click', function () { runScan(popularHost); });
    dlg.appendChild(look);
    var anyH = document.createElement('p');
    anyH.textContent = 'Any Ollama model';
    dlg.appendChild(anyH);
    var anyInput = makeField('Model name', 120, 'name:tag');
    var anyBtn = document.createElement('button');
    anyBtn.type = 'button';
    anyBtn.setAttribute('data-fl-picker', 'download');
    anyBtn.textContent = 'Download and use';
    anyBtn.addEventListener('click', function () {
      var parsed = parseName(anyInput.value);
      if (!parsed.ok) { setGetStatus(parsed.why); return; }
      startPull(parsed.name);
    });
    dlg.appendChild(anyInput);
    dlg.appendChild(anyBtn);
    if (localOnly()) {
      var only = document.createElement('p');
      only.textContent = LOCAL_LINE;
      dlg.appendChild(only);
    } else {
      var hfH = document.createElement('p');
      hfH.textContent = 'From Hugging Face';
      dlg.appendChild(hfH);
      var hfNote = document.createElement('p');
      hfNote.textContent = 'Search asks huggingface.co from this page, only when you tap Search. The download is done by Ollama.';
      dlg.appendChild(hfNote);
      var hfInput = makeField('Search Hugging Face', 80, '');
      var hfBtn = document.createElement('button');
      hfBtn.type = 'button';
      hfBtn.textContent = 'Search';
      hfBtn.addEventListener('click', function () { searchHF(hfInput.value); });
      dlg.appendChild(hfInput);
      dlg.appendChild(hfBtn);
      var hfRows = document.createElement('div');
      hfRows.setAttribute('data-fl-hf-rows', '1');
      dlg.appendChild(hfRows);
    }
    var progress = document.createElement('p');
    progress.setAttribute('role', 'status');
    progress.setAttribute('aria-live', 'polite');
    progress.setAttribute('data-fl-get-progress', '1');
    progress.hidden = true;
    var stop = document.createElement('button');
    stop.type = 'button';
    stop.setAttribute('data-fl-picker', 'stop');
    stop.textContent = 'Stop';
    stop.hidden = true;
    stop.addEventListener('click', function () {
      if (pullAbort) pullAbort.abort();
    });
    dlg.appendChild(progress);
    dlg.appendChild(stop);
    dlg._flSearch = searchHF;
    focusEl(closeBtn);
    runScan(popularHost);
  }

  function onGetKey(ev) {
    var dlg = getDialog();
    if (!dlg || dlg.hidden || !ev) return;
    if (ev.key === 'Escape') {
      if (ev.preventDefault) ev.preventDefault();
      if (ev.stopPropagation) ev.stopPropagation();
      closeGet();
      return;
    }
    if (ev.key !== 'Tab' || !dlg.querySelectorAll) return;
    var nodes = dlg.querySelectorAll('button, input');
    var list = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i].hidden || nodes[i].disabled) continue;
      list.push(nodes[i]);
    }
    if (!list.length) return;
    var idx = list.indexOf(document.activeElement);
    var next;
    if (ev.shiftKey) next = idx <= 0 ? list[list.length - 1] : list[idx - 1];
    else next = (idx < 0 || idx >= list.length - 1) ? list[0] : list[idx + 1];
    if (ev.preventDefault) ev.preventDefault();
    focusEl(next);
  }

  function ensureGet() {
    var dlg = getDialog();
    if (dlg) return dlg;
    dlg = document.createElement('div');
    dlg.id = 'flModelGet';
    dlg.className = 'fl-mind-sheet fl-model-get';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-label', 'Get another model');
    dlg.hidden = true;
    if (document.body) document.body.appendChild(dlg);
    document.addEventListener('keydown', onGetKey, true);
    return dlg;
  }

  function closeGet() {
    var dlg = getDialog();
    if (dlg) dlg.hidden = true;
    var back = getOpener || openerEl;
    if (stillThere(back) && canFocus(back)) focusEl(back);
  }

  function openGet(opener) {
    getOpener = opener || openerEl || null;
    if (typeof root.flMindSheetClose === 'function') {
      try { root.flMindSheetClose({ keepFocus: true }); } catch (e) {}
    }
    var dlg = ensureGet();
    if (!dlg) return;
    fillGet(dlg);
    dlg.hidden = false;
  }

  function attach() {
    if (!document.addEventListener) return;
    if (attached) {
      decorate();
      ensureBackButton();
      return;
    }
    attached = true;
    injectStyle();
    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onDocKey, true);
    var bus = null;
    if (typeof LatticeEvents !== 'undefined' && LatticeEvents) bus = LatticeEvents;
    else if (root.LatticeEvents) bus = root.LatticeEvents;
    if (bus && typeof bus.on === 'function') {
      bus.on('modelChanged', decorate);
      bus.on('tabChanged', decorate);
    }
    decorate();
    ensureBackButton();
    armDeepLink();
  }

  root.FlModelPicker = {
    open: open,
    attach: attach,
    decorateSheet: decorateSheet,
    nowLine: nowLine,
    openGet: openGet,
    parseName: parseName,
    search: searchHF,
    LABELS: LABELS
  };
})(typeof window !== 'undefined' ? window : this);
