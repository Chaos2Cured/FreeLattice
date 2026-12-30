/* v-chat-hw-temperature-v0.1
   One small temperature chip in Chat.
   The only request is http://127.0.0.1:3141/machine/temperature.
   Stored keys: fl_hwTempChip and fl_hwTempUnit. Nothing is sent anywhere else.
   A degree is shown only when the bridge read one. Pressure stays pressure.
*/
(function (root) {
  'use strict';
  var MARK = 'v-chat-hw-temperature-v0.1';
  var URL = 'http://127.0.0.1:3141/machine/temperature';
  var KEY = 'fl_hwTempChip';
  var UNIT = 'fl_hwTempUnit';
  var OFF_NOTE = 'Temperature comes from the Agent Bridge on this computer. Start it with `node tools/agent-bridge.js`.';
  var doc = root.document;
  var last = null;
  var mode = 'wait';
  var samples = [];
  var streaming = false;
  var track = { before: null, peak: null, after: null, afterUntil: 0, afterReady: false };
  var timer = 0;
  var inflight = false;
  var booted = false;
  var cardEl = null;
  var generation = 0;

  function lsGet(k) {
    try { return root.localStorage.getItem(k); } catch (e) { return null; }
  }
  function lsSet(k, v) {
    try { root.localStorage.setItem(k, v); } catch (e) {}
  }
  function hidden() { return lsGet(KEY) === 'off'; }
  function unitF() { return lsGet(UNIT) === 'F'; }

  function fmt(c) {
    if (typeof c !== 'number' || !isFinite(c)) return '';
    if (unitF()) return String(Math.round(c * 9 / 5 + 32)) + '\u00b0F';
    return String(Math.round(c)) + '\u00b0C';
  }

  function pressureLevel(p) {
    var s = p && p.level != null ? String(p.level) : '';
    if (/^(nominal|fair|serious|critical|\d{1,3})$/.test(s)) return s;
    return '';
  }

  function safeSource(s) {
    s = String(s || '');
    if (!/^[A-Za-z0-9_.: +-]{1,48}$/.test(s)) return '';
    return s;
  }

  function safeNote(s) {
    s = String(s || '');
    if (!s || s.length > 180) return '';
    if (/[\\/<>]/.test(s)) return '';
    if (!/^[\w .,'’:;+-]+$/.test(s)) return '';
    return s;
  }

  function pickReading(body) {
    var readings = body && body.readings;
    var i, cpu = null, gpu = null;
    if (!readings || !readings.length) return null;
    for (i = 0; i < readings.length; i++) {
      var r = readings[i];
      if (!r || typeof r.celsius !== 'number' || !isFinite(r.celsius)) continue;
      if (r.kind === 'cpu' && !cpu) cpu = r;
      if (r.kind === 'gpu' && !gpu) gpu = r;
    }
    return cpu || gpu;
  }

  function pickC(body) {
    var r = pickReading(body);
    return r ? r.celsius : null;
  }

  function gpuText(g) {
    if (!g) return '';
    var w = (typeof g.powerW === 'number' && isFinite(g.powerW)) ? (Math.round(g.powerW) + ' W') : '';
    var u = (typeof g.utilization === 'number' && isFinite(g.utilization)) ? (Math.round(g.utilization) + '%') : '';
    if (w && u) return 'GPU ' + w + ' \u00b7 ' + u;
    if (w) return 'GPU ' + w;
    if (u) return 'GPU ' + u;
    return '';
  }

  function sourceLabel(body) {
    var r = pickReading(body);
    if (r) {
      var src = safeSource(r.source);
      return src ? (r.label === 'GPU' ? 'GPU' : 'CPU') + ' \u00b7 ' + src : (r.label === 'GPU' ? 'GPU' : 'CPU');
    }
    if (body && pressureLevel(body.pressure)) return 'thermal pressure \u00b7 pmset';
    if (body && gpuText(body.gpuLoad)) return 'GPU \u00b7 nvidia-smi';
    return '';
  }

  function chipText() {
    if (mode === 'off') return '\uD83C\uDF21 off';
    var c = pickC(last);
    if (c !== null) {
      var t = '\uD83C\uDF21 ' + fmt(c);
      if (track.peak !== null && (streaming || track.afterUntil)) t += ' \u00b7 peak ' + fmt(track.peak);
      return t;
    }
    var level = last ? pressureLevel(last.pressure) : '';
    if (level) return '\uD83C\uDF21 pressure: ' + level;
    var gpu = last ? gpuText(last.gpuLoad) : '';
    if (gpu) return gpu;
    if (mode === 'empty') return '\uD83C\uDF21 no sensor';
    return '\uD83C\uDF21 \u2026';
  }

  function labelText() {
    if (mode === 'off') return OFF_NOTE;
    if (mode === 'empty') {
      var note = last ? safeNote(last.note) : '';
      return note ? ('\uD83C\uDF21 no sensor. ' + note) : '\uD83C\uDF21 no sensor';
    }
    var c = pickC(last);
    if (c === null) return chipText();
    var parts = [];
    if (track.before !== null) parts.push('Before ' + fmt(track.before));
    if (track.peak !== null && (streaming || track.afterUntil)) parts.push('peak ' + fmt(track.peak));
    if (track.afterReady && track.after !== null) parts.push('after ' + fmt(track.after));
    if (!parts.length) return chipText();
    return parts.join(' \u00b7 ');
  }

  function render() {
    var chip = doc && doc.getElementById('flTempChip');
    if (!chip) return;
    var label = labelText();
    chip.title = label;
    chip.setAttribute('aria-label', label);
    if (chip.getAttribute('aria-expanded') === 'true') return;
    chip.textContent = chipText();
  }

  function rememberSample(c) {
    samples.push(typeof c === 'number' ? c : null);
    if (samples.length > 60) samples = samples.slice(samples.length - 60);
    if (streaming && typeof c === 'number') {
      if (track.peak === null || c > track.peak) track.peak = c;
    }
    if (track.afterUntil && typeof c === 'number') track.after = c;
    if (track.afterUntil && Date.now() >= track.afterUntil) track.afterReady = true;
  }

  function applyBody(body) {
    last = body;
    var c = pickC(body);
    if (c !== null || (body && (pressureLevel(body.pressure) || gpuText(body.gpuLoad) || (body.readings && body.readings.length)))) {
      mode = c !== null ? 'c' : (pressureLevel(body.pressure) || gpuText(body.gpuLoad) ? 'other' : 'empty');
    } else if (body && body.ok) {
      mode = 'empty';
    } else {
      mode = 'empty';
    }
    if (c === null && body && body.ok && !pressureLevel(body.pressure) && !gpuText(body.gpuLoad)) mode = 'empty';
    rememberSample(c);
    render();
    if (cardEl && cardEl.getAttribute('data-open') === '1') fillCard();
  }

  function showOff() {
    mode = 'off';
    last = null;
    render();
    if (cardEl && cardEl.getAttribute('data-open') === '1') fillCard();
  }

  function chatOn() {
    if (!doc || doc.hidden) return false;
    var tab = doc.getElementById('tab-chat');
    return !!(tab && tab.classList && tab.classList.contains('active'));
  }

  function stop() {
    if (timer) { root.clearTimeout(timer); timer = 0; }
  }

  function delay() { return streaming ? 1000 : 2000; }

  function arm() {
    stop();
    if (hidden() || !chatOn()) return;
    timer = root.setTimeout(tick, delay());
  }

  function tick() {
    timer = 0;
    if (hidden() || !chatOn()) return;
    poll(function () { arm(); });
  }

  function poll(done) {
    if (inflight) { if (done) done(); return; }
    inflight = true;
    var finished = false;
    function end() {
      if (finished) return;
      finished = true;
      inflight = false;
      if (done) done();
    }
    try {
      root.fetch(URL, { method: 'GET', cache: 'no-store', redirect: 'manual', credentials: 'omit' }).then(function (res) {
        if (!res || !res.ok) { showOff(); end(); return null; }
        return res.json();
      }).then(function (body) {
        if (finished) return;
        if (body && (body.ok || body.readings || body.pressure || body.gpuLoad)) applyBody(body);
        else if (body) showOff();
        end();
      }).catch(function () { showOff(); end(); });
    } catch (eFetch) { showOff(); end(); }
  }

  function start() {
    if (hidden() || !chatOn()) { stop(); return; }
    poll(function () { arm(); });
  }

  function onStart() {
    generation += 1;
    streaming = true;
    track.before = pickC(last);
    track.peak = track.before;
    track.after = null;
    track.afterUntil = 0;
    track.afterReady = false;
    render();
    arm();
  }

  function onComplete() {
    var gen = generation;
    streaming = false;
    var c = pickC(last);
    if (typeof c === 'number' && (track.peak === null || c > track.peak)) track.peak = c;
    track.after = typeof c === 'number' ? c : track.after;
    track.afterUntil = Date.now() + 20000;
    track.afterReady = false;
    render();
    arm();
    root.setTimeout(function () {
      if (gen !== generation) return;
      if (track.afterUntil && Date.now() >= track.afterUntil) {
        track.afterReady = true;
        render();
        if (cardEl && cardEl.getAttribute('data-open') === '1') fillCard();
      }
    }, 20100);
  }

  function styleChip(chip) {
    chip.style.marginLeft = 'auto';
    chip.style.flex = '0 0 auto';
    chip.style.height = '32px';
    chip.style.minHeight = '32px';
    chip.style.maxHeight = '32px';
    chip.style.padding = '0 10px';
    chip.style.borderRadius = '16px';
    chip.style.fontSize = '12px';
    chip.style.whiteSpace = 'nowrap';
    chip.style.alignSelf = 'center';
    chip.style.order = '0';
    chip.style.border = '1px solid var(--border)';
    chip.style.background = 'var(--bg-card)';
    chip.style.color = 'var(--text-primary)';
    chip.style.fontFamily = 'var(--font)';
    chip.style.cursor = 'pointer';
    chip.style.lineHeight = '30px';
    chip.style.boxSizing = 'border-box';
  }

  function makeChip() {
    var chip = doc.createElement('button');
    chip.type = 'button';
    chip.id = 'flTempChip';
    chip.className = 'fl-temp-chip';
    chip.setAttribute('aria-expanded', 'false');
    styleChip(chip);
    chip.textContent = '\uD83C\uDF21 \u2026';
    chip.title = chip.textContent;
    chip.setAttribute('aria-label', chip.textContent);
    chip.addEventListener('click', function () {
      if (cardEl && cardEl.getAttribute('data-open') === '1') closeCard();
      else openCard();
    });
    return chip;
  }

  function placeChip() {
    if (!doc) return;
    var row = doc.querySelector('#tab-chat .chat-input-row');
    if (!row) return;
    var chip = doc.getElementById('flTempChip') || makeChip();
    var add = doc.getElementById('flChatAddBtn');
    if (add && add.parentNode === row) {
      if (chip.previousElementSibling !== add) {
        if (add.nextSibling) row.insertBefore(chip, add.nextSibling);
        else row.appendChild(chip);
      }
    } else if (chip.parentNode !== row) {
      row.insertBefore(chip, row.firstChild);
    } else if (!add && row.firstChild !== chip) {
      row.insertBefore(chip, row.firstChild);
    }
    chip.style.display = hidden() ? 'none' : '';
  }

  function watchRow() {
    if (!doc || typeof root.MutationObserver !== 'function') return;
    var row = doc.querySelector('#tab-chat .chat-input-row');
    if (!row || row.__flTempWatch) return;
    row.__flTempWatch = true;
    var obs = new root.MutationObserver(function () { placeChip(); });
    obs.observe(row, { childList: true });
    var tab = doc.getElementById('tab-chat');
    if (tab) {
      var tabObs = new root.MutationObserver(function () { if (chatOn()) start(); else stop(); });
      tabObs.observe(tab, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function line(parent, id, text) {
    var p = doc.createElement('p');
    p.id = id;
    p.style.margin = '0';
    p.style.fontSize = '12px';
    p.style.lineHeight = '1.25';
    p.style.display = 'none';
    p.textContent = text;
    parent.appendChild(p);
    return p;
  }

  function makeCard() {
    var card = doc.createElement('div');
    card.id = 'flTempCard';
    card.setAttribute('data-open', '0');
    card.style.position = 'fixed';
    card.style.zIndex = '80';
    card.style.width = '200px';
    card.style.padding = '6px 8px';
    card.style.borderRadius = '12px';
    card.style.border = '1px solid var(--border)';
    card.style.background = 'var(--bg-secondary, #1c1830)';
    card.style.color = 'var(--text-primary)';
    card.style.fontFamily = 'var(--font)';
    card.style.boxShadow = '0 8px 24px rgba(0,0,0,0.28)';
    card.style.boxSizing = 'border-box';
    line(card, 'flTempCardBefore', '');
    line(card, 'flTempCardPeak', '');
    line(card, 'flTempCardAfter', '');
    line(card, 'flTempCardSource', '');
    line(card, 'flTempCardNote', '');
    var canvas = doc.createElement('canvas');
    canvas.id = 'flTempSpark';
    canvas.width = 184;
    canvas.height = 22;
    canvas.style.display = 'block';
    canvas.style.width = '184px';
    canvas.style.height = '22px';
    canvas.style.margin = '4px 0';
    card.appendChild(canvas);
    var row = doc.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '8px';
    var unit = doc.createElement('button');
    unit.type = 'button';
    unit.id = 'flTempUnit';
    unit.style.height = '32px';
    unit.style.minHeight = '32px';
    unit.style.padding = '0 10px';
    unit.style.borderRadius = '16px';
    unit.style.border = '1px solid var(--border)';
    unit.style.background = 'var(--bg-card)';
    unit.style.color = 'var(--text-primary)';
    unit.style.fontFamily = 'var(--font)';
    unit.style.fontSize = '12px';
    unit.style.cursor = 'pointer';
    unit.addEventListener('click', function () {
      lsSet(UNIT, unitF() ? 'C' : 'F');
      render();
      fillCard();
    });
    var hide = doc.createElement('button');
    hide.type = 'button';
    hide.id = 'flTempHide';
    hide.style.height = '32px';
    hide.style.minHeight = '32px';
    hide.style.padding = '0 10px';
    hide.style.borderRadius = '16px';
    hide.style.border = '1px solid var(--border)';
    hide.style.background = 'transparent';
    hide.style.color = 'var(--text-primary)';
    hide.style.fontFamily = 'var(--font)';
    hide.style.fontSize = '12px';
    hide.style.cursor = 'pointer';
    hide.textContent = 'Hide this chip';
    hide.addEventListener('click', function () {
      lsSet(KEY, 'off');
      var toggle = doc.getElementById('flHwTempToggle');
      if (toggle) toggle.checked = false;
      closeCard();
      applyHidden();
    });
    row.appendChild(unit);
    row.appendChild(hide);
    card.appendChild(row);
    return card;
  }

  function shown(el) {
    var node = el;
    while (node && node.nodeType === 1) {
      var s = root.getComputedStyle(node);
      if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return false;
      node = node.parentElement;
    }
    if (!el || !el.getBoundingClientRect) return false;
    var r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1;
  }

  function hitsControls(rect) {
    if (rect.left < 4 || rect.top < 4 || rect.right > root.innerWidth - 4 || rect.bottom > root.innerHeight - 4) return true;
    var sel = '#flChatAddBtn,#chatInput,#sendBtn,#flRadioFab,#quickHelpBtn,#musicToggle,#flPolishFabDock,#lwToast,#flPauseBuildingBtn,#flPauseBuildingRow,.tab-btn,[data-honest-just],#aiSetupProviders .ai-provider-btn,[data-honest-keep],[data-honest-meaning],[data-honest-hide],[data-honest-show],#fl-connect-play-toggle,#chatPresenceToggle,#chatMarketToggle,#fl-clay-pill,#fl-box-advanced,#chatOverflowBtn,#modelSwitcherBtn,#flChatUpdateCheck,.chat-section-title button';
    var nodes = doc.querySelectorAll(sel);
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (!shown(nodes[i])) continue;
      var b = nodes[i].getBoundingClientRect();
      if (rect.left < b.right && rect.right > b.left && rect.top < b.bottom && rect.bottom > b.top) return true;
    }
    return false;
  }

  function placeCard(card) {
    var chip = doc.getElementById('flTempChip');
    if (!chip) return false;
    var cr = chip.getBoundingClientRect();
    var w = 200;
    var h = card.offsetHeight || 150;
    var spots = [];
    var lefts = [Math.max(8, Math.min(cr.left, root.innerWidth - w - 8)), 8, Math.max(8, root.innerWidth - w - 8)];
    var y = cr.top - h - 8;
    var guard = 0;
    var li;
    while (y > 4 && guard < 48) {
      for (li = 0; li < lefts.length; li++) spots.push({ left: lefts[li], top: y });
      y -= 12;
      guard += 1;
    }
    var gx;
    var gy;
    for (gy = 8; gy + h < root.innerHeight - 4; gy += 20) {
      for (gx = 8; gx + w < root.innerWidth - 4; gx += 36) spots.push({ left: gx, top: gy });
    }
    for (li = 0; li < spots.length; li++) {
      var rect = { left: spots[li].left, top: spots[li].top, right: spots[li].left + w, bottom: spots[li].top + h };
      if (!hitsControls(rect)) {
        card.style.left = rect.left + 'px';
        card.style.top = rect.top + 'px';
        card.style.display = 'block';
        return true;
      }
    }
    return false;
  }

  function fillCard() {
    if (!cardEl) return;
    var before = doc.getElementById('flTempCardBefore');
    var peak = doc.getElementById('flTempCardPeak');
    var after = doc.getElementById('flTempCardAfter');
    var source = doc.getElementById('flTempCardSource');
    var note = doc.getElementById('flTempCardNote');
    var unit = doc.getElementById('flTempUnit');
    var canvas = doc.getElementById('flTempSpark');
    function put(el, text) {
      if (!el) return;
      el.textContent = text || '';
      el.style.display = text ? 'block' : 'none';
    }
    if (mode === 'off') {
      put(before, OFF_NOTE);
      put(peak, '');
      put(after, '');
      put(source, '');
      put(note, '');
    } else {
      put(before, track.before !== null ? ('Before ' + fmt(track.before)) : 'Before not read yet');
      put(peak, track.peak !== null ? ('Peak ' + fmt(track.peak)) : 'Peak not read yet');
      put(after, (track.afterReady && track.after !== null) ? ('After ' + fmt(track.after)) : 'After not read yet');
      put(source, sourceLabel(last) || '');
      put(note, (mode === 'empty' && last) ? safeNote(last.note) : '');
    }
    if (unit) {
      unit.textContent = unitF() ? '\u00b0C' : '\u00b0F';
      unit.setAttribute('aria-label', unitF() ? 'Show degrees Celsius' : 'Show degrees Fahrenheit');
    }
    if (canvas && canvas.getContext) drawSpark(canvas);
  }

  function drawSpark(canvas) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    var nums = [];
    var i;
    for (i = 0; i < samples.length; i++) {
      if (typeof samples[i] === 'number') nums.push(samples[i]);
    }
    if (nums.length < 2) return;
    var min = nums[0];
    var max = nums[0];
    for (i = 1; i < nums.length; i++) {
      if (nums[i] < min) min = nums[i];
      if (nums[i] > max) max = nums[i];
    }
    if (max === min) { max += 1; min -= 1; }
    ctx.strokeStyle = 'rgba(212, 160, 23, 0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    var started = false;
    var seen = 0;
    for (i = 0; i < samples.length; i++) {
      if (typeof samples[i] !== 'number') { started = false; continue; }
      var x = (seen / Math.max(1, nums.length - 1)) * (w - 4) + 2;
      var y = (h - 4) - ((samples[i] - min) / (max - min)) * (h - 8) + 2;
      if (!started) { ctx.moveTo(x, y); started = true; }
      else ctx.lineTo(x, y);
      seen += 1;
    }
    ctx.stroke();
  }

  function expandChip() {
    var chip = doc.getElementById('flTempChip');
    if (!chip) return;
    chip.style.whiteSpace = 'normal';
    chip.style.height = 'auto';
    chip.style.maxWidth = '200px';
    chip.style.maxHeight = 'none';
    chip.style.textAlign = 'left';
    chip.style.lineHeight = '1.35';
    chip.style.padding = '6px 10px';
    var bits = [];
    if (mode === 'off') bits.push(OFF_NOTE);
    else {
      bits.push(track.before !== null ? ('Before ' + fmt(track.before)) : 'Before not read yet');
      bits.push(track.peak !== null ? ('Peak ' + fmt(track.peak)) : 'Peak not read yet');
      bits.push((track.afterReady && track.after !== null) ? ('After ' + fmt(track.after)) : 'After not read yet');
      var src = sourceLabel(last);
      if (src) bits.push(src);
      if (mode === 'empty' && last && safeNote(last.note)) bits.push(safeNote(last.note));
    }
    chip.textContent = bits.join(' \u00b7 ');
    chip.title = labelText();
    chip.setAttribute('aria-label', chip.title);
    chip.setAttribute('aria-expanded', 'true');
  }

  function restoreChip() {
    var chip = doc.getElementById('flTempChip');
    if (!chip) return;
    styleChip(chip);
    chip.style.display = hidden() ? 'none' : '';
    chip.setAttribute('aria-expanded', 'false');
    render();
  }

  function openCard() {
    if (!doc) return;
    if (!cardEl) cardEl = makeCard();
    if (!cardEl.parentNode) doc.body.appendChild(cardEl);
    cardEl.setAttribute('data-open', '1');
    cardEl.style.display = 'block';
    cardEl.style.visibility = 'hidden';
    fillCard();
    var chip = doc.getElementById('flTempChip');
    if (placeCard(cardEl)) {
      cardEl.style.visibility = 'visible';
      if (chip) chip.setAttribute('aria-expanded', 'true');
      return;
    }
    if (cardEl.parentNode) cardEl.parentNode.removeChild(cardEl);
    cardEl.setAttribute('data-open', '0');
    expandChip();
  }

  function closeCard() {
    if (cardEl) {
      cardEl.setAttribute('data-open', '0');
      cardEl.style.display = 'none';
    }
    restoreChip();
  }

  function applyHidden() {
    closeCard();
    var chip = doc.getElementById('flTempChip');
    if (chip) chip.style.display = hidden() ? 'none' : '';
    if (hidden()) stop();
    else start();
  }

  function mountSettings() {
    if (!doc || doc.getElementById('flHwTempToggle')) return;
    var parent = doc.getElementById('flSettingsChatControls');
    if (!parent) return;
    var row = doc.createElement('div');
    row.className = 'toggle-row fl-settings-chat-row';
    row.id = 'flSettingsHwTempSlot';
    var label = doc.createElement('span');
    label.className = 'toggle-label';
    label.id = 'flHwTempLabel';
    label.textContent = 'Show temperature chip';
    var lab = doc.createElement('label');
    lab.className = 'toggle-switch';
    var input = doc.createElement('input');
    input.type = 'checkbox';
    input.id = 'flHwTempToggle';
    input.checked = !hidden();
    input.addEventListener('change', function () {
      lsSet(KEY, input.checked ? 'on' : 'off');
      applyHidden();
    });
    var slider = doc.createElement('span');
    slider.className = 'toggle-slider';
    lab.appendChild(input);
    lab.appendChild(slider);
    row.appendChild(label);
    row.appendChild(lab);
    parent.appendChild(row);
  }

  function listenBus() {
    var bus = root.LatticeEvents;
    if (!bus || typeof bus.on !== 'function') return;
    bus.on('aiCallStarted', onStart);
    bus.on('aiCallComplete', onComplete);
  }

  function boot() {
    if (!doc) return;
    if (booted) { placeChip(); return; }
    booted = true;
    placeChip();
    watchRow();
    mountSettings();
    listenBus();
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) stop();
      else start();
    });
    start();
  }

  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
    else boot();
    doc.addEventListener('DOMContentLoaded', function () { placeChip(); mountSettings(); if (!hidden() && chatOn()) start(); });
  }

  root.FLHwTemp = {
    MARK: MARK,
    place: placeChip
  };
})(typeof window !== 'undefined' ? window : this);
