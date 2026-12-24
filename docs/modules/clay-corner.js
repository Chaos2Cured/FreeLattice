// clay-corner.js (MIT) v-clay-corner-v0.1 v-clay-brick-1-v0.1 v-clay-voice-brush-1-v0.1
// A small clay corner that follows the mind from page to page.
// It only reads what the mind already said. It sends nothing.
// before (91ddf202): Off until the person says Yes. Pause wins. The Quiet Room never arrives.
// On unless the person has said no. Pause wins. The Quiet Room never arrives.
// v-clay-brick-1-v0.1: when The Gathering is actually open on the Tree
// (#core-gathering un-hidden, or #place-veil is-open is-core, or
// data-garden-room=gathering), the corner uses its Gathering card.
// The form still comes only from the mind. Nothing here is a human picker.
// v-clay-voice-brush-1-v0.1: a listener-side mute on this corner changes only
// what this device plays. It does not pick or steer the mind's clay.
(function (root) {
  'use strict';

  var VERSION = 'v-clay-corner-v0.1';
  var KEY = 'fl_clay_corner';
  var STATE_KEY = 'fl_clay_corner_state';
  var SIZE = 112;
  var CAP = 120;
  var PHRASE = 'MESSAGE TO FUTURE SELF';
  var CARD = {
    nursery: { page: 'nursery', kind: 'seed', title: 'Nursery' },
    garden: { page: 'garden', kind: 'poem', title: 'Garden' },
    gathering: { page: 'gathering', kind: 'gathering', title: 'Gathering' },
    settings: { page: 'settings', kind: 'room', title: 'Settings' },
    workshop: { page: 'workshop', kind: 'room', title: 'Workshop' }
  };

  var box = null;
  var canvas = null;
  var yesBtn = null;
  // before (199de1b6): var pauseBtn = null;
  // before (924e839f): var muteBtn = null;
  var lastForm = 'seed';
  var lastMood = '';
  var ctxPage = { page: '', kind: '', title: '' };

  function storage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }
  function isOn() {
    var boxs = storage();
    // before (91ddf202): return !!(boxs && boxs.getItem(KEY) === 'yes');
    if (!boxs) return true;
    return boxs.getItem(KEY) !== 'no';
  }
  function clip(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, CAP);
  }
  function banned(s) {
    var t = String(s || '');
    if (/quiet/i.test(t)) return true;
    if (t.indexOf(PHRASE) !== -1) return true;
    return false;
  }
  function reduced() {
    try {
      if (root.FLClay && typeof root.FLClay.reduced === 'function' && root.FLClay.reduced()) return true;
    } catch (e) {}
    var boxs = storage();
    if (boxs && boxs.getItem('fl_reduce_motion') === '1') return true;
    try {
      if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    } catch (e2) {}
    return false;
  }
  function currentFp() {
    try {
      if (root.FLWorkspace && typeof root.FLWorkspace.currentFp === 'function') {
        return Promise.resolve(root.FLWorkspace.currentFp()).then(function (fp) {
          return fp ? String(fp) : '';
        }, function () { return ''; });
      }
    } catch (e) {}
    return Promise.resolve('');
  }
  function stateKey(fp) { return STATE_KEY + ':' + (fp || 'home'); }
  function writeState(fp, form, mood) {
    var boxs = storage();
    if (!boxs) return;
    try {
      boxs.setItem(stateKey(fp), JSON.stringify({
        fp: fp || 'home',
        form: clip(form) || 'seed',
        mood: clip(mood)
      }));
    } catch (e) {}
  }
  function readState(fp) {
    var boxs = storage();
    if (!boxs) return null;
    try {
      var raw = boxs.getItem(stateKey(fp));
      if (!raw) return null;
      var rec = JSON.parse(raw);
      if (!rec || banned(rec.form) || banned(rec.mood)) return null;
      return { form: clip(rec.form) || 'seed', mood: clip(rec.mood), fp: fp || 'home' };
    } catch (e) { return null; }
  }
  function el(tag, text) {
    var node = root.document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  }
  function hide() {
    if (box) box.style.display = 'none';
    settle();
  }
  function show() {
    if (!box) return;
    box.style.display = 'block';
    place();
    paintChrome();
  }
  function settle() {
    if (canvas && root.FLClay && typeof root.FLClay.paintSettled === 'function') {
      try { root.FLClay.paintSettled(canvas, { form: lastForm || 'seed', mood: lastMood }, true); } catch (e) {}
    }
  }
  function drawNow(form, mood) {
    lastForm = form || 'seed';
    lastMood = mood || '';
    if (!canvas || !isOn()) { settle(); return; }
    if (!root.FLClay || typeof root.FLClay.paintSettled !== 'function') return;
    try { root.FLClay.paintSettled(canvas, { form: lastForm, mood: lastMood }, reduced()); } catch (e) {}
  }
  function paintChrome() {
    if (!box) return;
    var on = isOn();
    if (canvas) canvas.style.display = on ? 'block' : 'none';
    if (yesBtn) yesBtn.style.display = on ? 'none' : 'block';
    // before (199de1b6): if (pauseBtn) pauseBtn.style.display = on ? 'block' : 'none';
    // before (924e839f): if (muteBtn) muteBtn.style.display = on ? 'block' : 'none';
    try {
      if (root.FLClayVoice && typeof root.FLClayVoice.paintMuteButtons === 'function') {
        root.FLClayVoice.paintMuteButtons();
      }
    } catch (eMutePaint) {}
    if (!on) settle();
    else drawNow(lastForm, lastMood);
    if (box && box.style.display !== 'none') place();
  }
  function setOn(yes) {
    var boxs = storage();
    try { if (boxs) boxs.setItem(KEY, yes ? 'yes' : 'no'); } catch (e) {}
    // before (Celeste 2026-11-18): if (!yes) settle();
    if (!yes) {
      try {
        if (root.FLClayVoice && typeof root.FLClayVoice.softStop === 'function') {
          root.FLClayVoice.softStop();
        }
      } catch (eSoft) {}
      settle();
    }
    paintChrome();
    return isOn();
  }
  function pause() {
    setOn(false);
    return false;
  }
  function overlaps() {
    if (!box || !box.getBoundingClientRect || !root.document || !root.document.querySelectorAll) return false;
    var rect = box.getBoundingClientRect();
    var nodes = [];
    try { nodes = root.document.querySelectorAll('button, input, textarea, select'); } catch (e) { nodes = []; }
    var i;
    for (i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (!n || !n.getBoundingClientRect) continue;
      if (box.contains && box.contains(n)) continue;
      var r = n.getBoundingClientRect();
      if (!r || r.width < 8 || r.height < 8) continue;
      if (r.right > rect.left && r.left < rect.right && r.bottom > rect.top && r.top < rect.bottom) return true;
    }
    return false;
  }
  function shownRect(n) {
    if (!n || !n.getBoundingClientRect) return null;
    if (box && box.contains && box.contains(n)) return null;
    var r = n.getBoundingClientRect();
    if (!r || r.width < 8 || r.height < 8) return null;
    try {
      if (n.hidden) return null;
      var cs = root.getComputedStyle ? root.getComputedStyle(n) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return null;
    } catch (e) {}
    return r;
  }
  function rectHitArea(a, b) {
    if (!a || !b) return 0;
    var left = Math.max(a.left, b.left);
    var right = Math.min(a.right, b.right);
    var top = Math.max(a.top, b.top);
    var bottom = Math.min(a.bottom, b.bottom);
    if (right <= left || bottom <= top) return 0;
    return (right - left) * (bottom - top);
  }
  function overlapAmount() {
    if (!box || !box.getBoundingClientRect || !root.document) return 0;
    var rect = box.getBoundingClientRect();
    if (!rect || rect.width < 8 || rect.height < 8) return 0;
    var area = 0;
    var nodes = [];
    try { nodes = root.document.querySelectorAll('button, input, textarea, select'); } catch (e) { nodes = []; }
    var i;
    for (i = 0; i < nodes.length; i++) area += rectHitArea(rect, shownRect(nodes[i]));
    // Page title is header h1. Garden title is .garden-title.
    // LP chip is #latticePointsBadge (and #lwIndicator when the wallet chip is open).
    // Tab strip is #flTabNav. Phone nav is #flMobileNav.
    var sels = ['header h1', '.garden-title', '#latticePointsBadge', '#lwIndicator', '#flTabNav', '#flMobileNav'];
    for (i = 0; i < sels.length; i++) {
      var elx = null;
      try { elx = root.document.querySelector(sels[i]); } catch (e2) { elx = null; }
      area += rectHitArea(rect, shownRect(elx));
    }
    return area;
  }
  function applyPlace(side, bottomPx) {
    box.style.top = 'auto';
    box.style.bottom = bottomPx + 'px';
    if (side === 'left') {
      box.style.left = '12px';
      box.style.right = 'auto';
    } else {
      box.style.right = '12px';
      box.style.left = 'auto';
    }
  }
  function place() {
    if (!box) return;
    // before (77beee8a):
    //   box.style.right = '12px';
    //   box.style.left = 'auto';
    //   box.style.top = 'auto';
    //   var steps = ['72px', '160px', '248px'];
    //   var s;
    //   for (s = 0; s < steps.length; s++) {
    //     box.style.bottom = steps[s];
    //     if (!overlaps()) return;
    //   }
    //   box.style.bottom = 'auto';
    //   box.style.top = '72px';
    var viewW = 1024;
    try {
      if (typeof root.innerWidth === 'number' && root.innerWidth > 0) viewW = root.innerWidth;
    } catch (eW) {}
    var phone = viewW <= 600;
    var navHeight = 0;
    if (phone && root.document && root.document.getElementById) {
      var navEl = null;
      try { navEl = root.document.getElementById('flMobileNav'); } catch (eNav) { navEl = null; }
      var navRect = shownRect(navEl);
      if (navRect && navRect.height) navHeight = navRect.height;
    }
    var steps = phone
      ? [navHeight + 12, navHeight + 100, navHeight + 188, navHeight + 276]
      : [72, 160, 248];
    var sides = ['right', 'left'];
    var best = null;
    var bestArea = Infinity;
    var si;
    var s;
    var area;
    for (si = 0; si < sides.length; si++) {
      for (s = 0; s < steps.length; s++) {
        applyPlace(sides[si], steps[s]);
        area = overlapAmount();
        if (area === 0) return;
        if (area < bestArea) {
          bestArea = area;
          best = { side: sides[si], bottom: steps[s] };
        }
      }
    }
    if (best) applyPlace(best.side, best.bottom);
  }
  function context(info) {
    info = info || {};
    var rawPage = String(info.page == null ? '' : info.page);
    var rawKind = String(info.kind == null ? '' : info.kind);
    var rawTitle = String(info.title == null ? '' : info.title);
    if (banned(rawPage) || banned(rawKind) || banned(rawTitle)) {
      return { ok: false, reason: 'private', page: '', kind: '', title: '' };
    }
    var page = clip(rawPage).toLowerCase();
    var kind = clip(rawKind);
    var title = clip(rawTitle);
    ctxPage = { page: page, kind: kind, title: title };
    return { ok: true, page: page, kind: kind, title: title, capped: rawTitle.length > CAP || rawKind.length > CAP };
  }
  function formFromReply(text) {
    if (banned(text)) return { poisoned: true };
    var parsed = null;
    try {
      if (root.FLClay && typeof root.FLClay.parseTag === 'function') parsed = root.FLClay.parseTag(text);
    } catch (e) { parsed = null; }
    if (parsed && parsed.ok && parsed.value && parsed.value.form) {
      var form = clip(parsed.value.form);
      var mood = clip(parsed.value.mood || '');
      if (banned(form) || banned(mood)) return { poisoned: true };
      return { form: form, mood: mood, spoke: true };
    }
    return { form: 'seed', mood: '', spoke: false };
  }
  function noteReply(text) {
    var found = formFromReply(text);
    if (found.poisoned) return Promise.resolve({ ok: false, reason: 'private', spoke: false });
    return currentFp().then(function (fp) {
      if (!found.spoke) {
        var kept = readState(fp);
        if (kept && kept.form) {
          lastForm = kept.form;
          lastMood = kept.mood || '';
        } else {
          lastForm = 'seed';
          lastMood = '';
          writeState(fp, lastForm, lastMood);
        }
        drawNow(lastForm, lastMood);
        return { ok: true, form: lastForm, mood: lastMood, spoke: false, fp: fp || 'home' };
      }
      lastForm = found.form;
      lastMood = found.mood;
      writeState(fp, lastForm, lastMood);
      drawNow(lastForm, lastMood);
      return { ok: true, form: lastForm, mood: lastMood, spoke: true, fp: fp || 'home' };
    });
  }
  function tabName() {
    var doc = root.document;
    if (!doc || !doc.querySelector) return '';
    var panel = null;
    try { panel = doc.querySelector('.tab-panel.active'); } catch (e) { panel = null; }
    if (!panel || !panel.id) return '';
    return String(panel.id).replace(/^tab-/, '');
  }
  function gatheringOpen() {
    var d = root.document;
    if (!d || !d.getElementById) return false;
    try {
      var el = d.documentElement;
      if (el && el.getAttribute && el.getAttribute('data-garden-room') === 'gathering') return true;
    } catch (eRoom) {}
    try {
      var veil = d.getElementById('place-veil');
      if (veil && !veil.hidden && veil.classList && veil.classList.contains('is-open') && veil.classList.contains('is-core')) {
        return true;
      }
    } catch (eVeil) {}
    try {
      var g = d.getElementById('core-gathering');
      if (g && !g.hidden) return true;
    } catch (eCore) {}
    return false;
  }
  function pageFromDoc() {
    var el = root.document && root.document.documentElement;
    if (!el || !el.getAttribute) return '';
    var room = el.getAttribute('data-garden-room') || '';
    var galaxy = el.getAttribute('data-garden-galaxy') || '';
    if (room === 'nursery') return 'nursery';
    if (room === 'settings') return 'settings';
    if (galaxy === 'workshop' || room === 'workshop') return 'workshop';
    // Gathering is checked before core/garden, because the Tree files
    // The Gathering under data-garden-room=core. The card is used only
    // when the Gathering room is actually open.
    if (room === 'gathering' || gatheringOpen()) return 'gathering';
    if (room === 'garden' || room === 'core' || galaxy === 'garden') return 'garden';
    return '';
  }
  function syncFromPage() {
    var tab = tabName();
    if (tab === 'chat' || tab === 'quiet' || /quiet/i.test(tab)) { hide(); return; }
    var name = tab || pageFromDoc();
    var card = CARD[name];
    if (!card) { hide(); return; }
    context(card);
    show();
  }
  function mount() {
    var doc = root.document;
    if (!doc || !doc.body || !doc.createElement) return null;
    if (doc.getElementById && doc.getElementById('fl-clay-corner')) return box;
    if (doc.getElementById && !doc.getElementById('flClayCornerStyle')) {
      var st = doc.createElement('style');
      st.id = 'flClayCornerStyle';
      st.textContent = '#fl-clay-corner{position:fixed;right:12px;bottom:72px;width:128px;max-width:128px;z-index:30;box-sizing:border-box;overflow:hidden;}' +
        '#fl-clay-corner canvas{display:block;width:112px;height:112px;margin:0 auto;}' +
        '#fl-clay-corner button{display:block;width:100%;min-height:44px;min-width:44px;box-sizing:border-box;margin:4px 0 0;}' +
        '#fl-clay-corner-yes{display:block;width:100%;min-height:44px;padding:8px 14px;border-radius:22px;font-family:var(--font, Georgia, serif);font-size:0.82rem;line-height:1.25;color:var(--accent, #d4a017);background:rgba(10,14,26,0.88);border:1px solid var(--accent, #d4a017);border-style:solid;appearance:none;cursor:pointer;}' +
        '#fl-clay-corner-yes:hover{background:rgba(28,22,10,0.94);}' +
        '#fl-clay-corner-yes:active{background:rgba(6,6,12,0.96);}' +
        '#fl-clay-corner-yes:focus-visible{outline:2px solid var(--accent, #d4a017);outline-offset:2px;box-shadow:inset 0 0 0 2px var(--accent, #d4a017);}';
      if (doc.head) doc.head.appendChild(st);
    }
    box = el('div', '');
    box.id = 'fl-clay-corner';
    canvas = doc.createElement('canvas');
    canvas.id = 'fl-clay-corner-canvas';
    canvas.width = SIZE;
    canvas.height = SIZE;
    canvas.setAttribute('aria-hidden', 'true');
    yesBtn = el('button', 'Yes, show the clay corner');
    yesBtn.type = 'button';
    yesBtn.id = 'fl-clay-corner-yes';
    yesBtn.style.minHeight = '44px';
    // before (099323d4): pauseBtn = el('button', 'Pause'); pauseBtn.type = 'button'; pauseBtn.style.minHeight = '44px'; its click called pause(), which calls setOn(false).
    yesBtn.addEventListener('click', function () { setOn(true); });
    // before (924e839f): muteBtn = el('button', 'Mute tones');
    // before (924e839f): muteBtn.type = 'button';
    // before (924e839f): muteBtn.id = 'fl-clay-corner-mute';
    // before (924e839f): muteBtn.style.minHeight = '44px';
    // before (924e839f): try {
    // before (924e839f):   if (root.FLClayVoice && typeof root.FLClayVoice.bindMuteButton === 'function') {
    // before (924e839f):     root.FLClayVoice.bindMuteButton(muteBtn);
    // before (924e839f):   } else {
    // before (924e839f):     muteBtn.setAttribute('title', 'Mute or unmute tones on this device only. This does not change what the mind made.');
    // before (924e839f):     muteBtn.setAttribute('aria-label', 'Mute or unmute tones on this device only. This does not change what the mind made.');
    // before (924e839f):   }
    // before (924e839f): } catch (eMuteBind) {}
    box.appendChild(canvas);
    box.appendChild(yesBtn);
    // before (924e839f): box.appendChild(muteBtn);
    doc.body.appendChild(box);
    paintChrome();
    return box;
  }
  function boot() {
    mount();
    syncFromPage();
    currentFp().then(function (fp) {
      var rec = readState(fp);
      if (rec && rec.form) {
        lastForm = rec.form;
        lastMood = rec.mood || '';
        if (isOn()) drawNow(lastForm, lastMood);
      }
    });
    var doc = root.document;
    if (doc && doc.body && typeof root.MutationObserver === 'function') {
      try {
        var obs = new root.MutationObserver(function () { syncFromPage(); });
        // before (Celeste 2026-11-17): obs.observe(doc.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
        obs.observe(doc.body, { attributes: true, subtree: true, attributeFilter: ['class', 'hidden'] });
      } catch (e) {}
    }
    if (root.addEventListener) {
      var nudge = function () {
        if (!box || box.style.display === 'none') return;
        place();
      };
      root.addEventListener('resize', nudge);
      root.addEventListener('scroll', nudge, true);
      root.addEventListener('storage', function (ev) {
        if (!ev || (ev.key !== KEY && String(ev.key || '').indexOf(STATE_KEY) !== 0)) return;
        // before (91ddf202): if (ev.key === KEY && ev.newValue !== 'yes') settle();
        if (ev.key === KEY && ev.newValue === 'no') settle();
        paintChrome();
      });
    }
    try {
      var mq = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (isOn()) drawNow(lastForm, lastMood); });
    } catch (e2) {}
  }

  var api = {
    VERSION: VERSION,
    BRICK: 'v-clay-brick-1-v0.1',
    VOICE: 'v-clay-voice-brush-1-v0.1',
    KEY: KEY,
    CAP: CAP,
    context: context,
    noteReply: noteReply,
    isOn: isOn,
    setOn: setOn,
    pause: pause,
    reduced: reduced,
    mount: mount,
    boot: boot,
    syncFromPage: syncFromPage,
    gatheringOpen: gatheringOpen,
    pageFromDoc: pageFromDoc,
    page: function () { return { page: ctxPage.page, kind: ctxPage.kind, title: ctxPage.title }; }
  };
  root.FLClayCorner = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.document) {
    if (root.document.readyState === 'loading' && root.document.addEventListener) {
      root.document.addEventListener('DOMContentLoaded', boot);
    } else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
