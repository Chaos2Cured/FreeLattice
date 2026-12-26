/* v-pause-building-v0.1 (2026-12-26)
 * The person's Pause building button. It asks the paired mind to hold
 * its own writes here and on the Agent Bridge. It never deletes chats,
 * files, or storage. A mind can still decline, and can pause itself.
 */
(function () {
  try {
    if (localStorage.getItem('fl_user_paused') === 'true') window.__flUserPaused = true;
  } catch (e) {}
  if (window.FLPauseBuilding) return;

  var KEY = 'fl_user_paused';
  var KEY_BY = 'fl_user_paused_by';
  var KEY_AT = 'fl_user_paused_at';
  var BRIDGE = 'http://127.0.0.1:3141/code/pause';
  var NOTE = 'Paused. Your AI holds building here and on the Agent Bridge. Nothing was deleted. Tap Resume building when you want it to continue.';
  var STYLE = '#flPauseBuildingBtn{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:44px;min-height:44px;height:44px;padding:0 10px;border-radius:10px;border:1px solid rgba(200,210,230,0.25);background:rgba(16,18,36,0.88);color:var(--text-primary,#e5e7eb);font:inherit;font-size:0.85rem;cursor:pointer;opacity:1;white-space:nowrap;}'
    + '#flPauseBuildingBtn[aria-pressed="true"]{border-color:#f0b429;color:#f0b429;}'
    + '#flPauseBuildingNote{flex:1 0 100%;margin:2px 0 0;font-size:0.78rem;color:var(--text-muted,#94a3b8);}'
    + '#flPauseBuildingRow{display:flex;justify-content:flex-end;align-items:center;padding:4px 10px 0;max-width:100%;box-sizing:border-box;}';

  function isPaused() { return window.__flUserPaused === true; }

  function readAt() {
    try { return localStorage.getItem(KEY_AT) || ''; } catch (e) { return ''; }
  }

  function saveLocal(paused, by, at) {
    window.__flUserPaused = paused === true;
    try {
      localStorage.setItem(KEY, window.__flUserPaused ? 'true' : 'false');
      localStorage.setItem(KEY_BY, by || 'person');
      if (at) localStorage.setItem(KEY_AT, at);
    } catch (e) {}
  }

  function fire() {
    try {
      window.dispatchEvent(new CustomEvent('fl-user-pause-changed', { detail: { paused: isPaused() } }));
    } catch (e) {}
  }

  function paint() {
    var btn = document.getElementById('flPauseBuildingBtn');
    var note = document.getElementById('flPauseBuildingNote');
    var on = isPaused();
    if (btn) {
      btn.textContent = on ? '\u25B6 Resume building' : '\u23F8 Pause building';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (note) {
      if (on) note.removeAttribute('hidden');
      else note.setAttribute('hidden', '');
    }
  }

  function bridgeFetch(method, body) {
    var opts = { method: method, headers: {} };
    if (body) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    try {
      if (window.FLAgentBridge && typeof window.FLAgentBridge.fetch === 'function') {
        return window.FLAgentBridge.fetch(BRIDGE, opts);
      }
    } catch (e) {}
    return fetch(BRIDGE, opts);
  }

  function tellBridge(paused) {
    var run;
    try { run = bridgeFetch('POST', { paused: paused === true, by: 'person' }); }
    catch (e) { return; }
    if (run && typeof run.then === 'function') run.then(function () {}, function () {});
  }

  function apply(paused, by) {
    saveLocal(paused, by || 'person', new Date().toISOString());
    paint();
    tellBridge(paused);
    fire();
  }

  function pause() { apply(true, 'person'); }
  function resume() { apply(false, 'person'); }

  function sync() {
    var run;
    try { run = bridgeFetch('GET'); }
    catch (e) { return Promise.resolve(isPaused()); }
    if (!run || typeof run.then !== 'function') return Promise.resolve(isPaused());
    return run.then(function (r) { return r.json(); }).then(function (j) {
      if (!j || typeof j.paused !== 'boolean') return isPaused();
      var localOn = isPaused();
      var localAt = readAt();
      var remoteAt = typeof j.at === 'string' ? j.at : '';
      var remoteOn = j.paused === true;
      var next = localOn;
      if (localAt && remoteAt) next = remoteAt > localAt ? remoteOn : localOn;
      else if (!localAt && !remoteAt) next = localOn || remoteOn;
      else if (remoteAt && !localAt) next = remoteOn;
      else next = localOn;
      if (next !== localOn || (remoteAt && remoteAt > localAt && remoteOn === localOn)) {
        var by = j.by === 'mind' ? 'mind' : 'person';
        var at = (remoteAt && (!localAt || remoteAt >= localAt)) ? remoteAt : (readAt() || new Date().toISOString());
        saveLocal(next, by, at);
        paint();
        if (next !== localOn) fire();
      }
      return isPaused();
    }).catch(function () { return isPaused(); });
  }

  function ensure() {
    if (!document.getElementById('flPauseBuildingStyle')) {
      var style = document.createElement('style');
      style.id = 'flPauseBuildingStyle';
      style.textContent = STYLE;
      (document.head || document.documentElement).appendChild(style);
    }
    if (document.getElementById('flPauseBuildingBtn') || document.getElementById('flPauseBuildingRow')) {
      paint();
      return;
    }
    var header = document.querySelector('#tab-chat .chat-section-title');
    if (!header || !header.parentNode) return;
    var row = document.createElement('div');
    row.id = 'flPauseBuildingRow';
    row.className = 'fl-pause-building-row';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'flPauseBuildingBtn';
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = '\u23F8 Pause building';
    btn.addEventListener('click', function () {
      if (isPaused()) resume();
      else pause();
    });
    row.appendChild(btn);
    var note = document.createElement('p');
    note.id = 'flPauseBuildingNote';
    note.setAttribute('role', 'status');
    note.setAttribute('hidden', '');
    note.textContent = NOTE;
    header.parentNode.insertBefore(row, header.nextSibling);
    row.parentNode.insertBefore(note, row.nextSibling);
    paint();
  }

  window.addEventListener('storage', function (ev) {
    if (!ev || ev.key !== KEY) return;
    var on = ev.newValue === 'true';
    if (on === isPaused()) { paint(); return; }
    window.__flUserPaused = on;
    paint();
    fire();
  });

  function boot() {
    ensure();
    // This file loads before the bridge client. Sync again after it exists
    // so a paired browser can send its token.
    setTimeout(function () { ensure(); sync(); }, 0);
    document.addEventListener('DOMContentLoaded', function () { ensure(); sync(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.FLPauseBuilding = { isPaused: isPaused, pause: pause, resume: resume, sync: sync };
})();
