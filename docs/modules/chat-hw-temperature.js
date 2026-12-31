/* v-chat-hw-temperature-v0.1
   One small temperature chip in Chat.
   The only request is http://127.0.0.1:3141/machine/temperature.
   // before (70a96fe4): Stored keys: fl_hwTempChip and fl_hwTempUnit. Nothing is sent anywhere else.
   Stored keys: fl_hwTempChip, fl_hwTempUnit, and fl_hwTempReplies. Nothing is sent anywhere else.
   A degree is shown only when the bridge read one. Pressure stays pressure.
*/
/* v-chat-hw-gauge-energy-v0.1
   The energy of each reply, on this computer. No score. No estimate.
*/
(function (root) {
  'use strict';
  var MARK = 'v-chat-hw-temperature-v0.1';
  var URL = 'http://127.0.0.1:3141/machine/temperature';
  var KEY = 'fl_hwTempChip';
  var UNIT = 'fl_hwTempUnit';
  var REPLIES = 'fl_hwTempReplies';
  var OFF_NOTE = 'Temperature comes from the Agent Bridge on this computer. Start it with `node tools/agent-bridge.js`.';
  var doc = root.document;
  var last = null;
  var mode = 'wait';
  var samples = [];
  var streaming = false;
  var track = { before: null, peak: null, after: null, afterUntil: 0, afterReady: false };
  var replies = [];
  var listEpoch = 0;
  var replySeq = 0;
  var WORDS_FALLBACK = 'Prompt kept on this device';
  var WORDS_PENDING = '\u2026';
  var WORDS_LIMIT = 120;
  var energy = {
    open: false,
    saved: false,
    startAt: 0,
    words: '',
    kind: '',
    samples: [],
    joules: null,
    source: '',
    tokens: null,
    seconds: null,
    tps: null,
    local: null,
    stopped: false
  };
  var timer = 0;
  var inflight = false;
  var booted = false;
  var cardEl = null;
  var generation = 0;
  var placedW = 0;
  var placedH = 0;
  var placedReady = false;
  var cardPlacing = false;
  var chipPlacing = false;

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
    placeChip();
  }

  function rememberSample(c) {
    samples.push(typeof c === 'number' ? c : null);
    if (samples.length > 60) samples = samples.slice(samples.length - 60);
    if (streaming && typeof c === 'number') {
      if (track.peak === null || c > track.peak) track.peak = c;
    }
    if (track.afterUntil && typeof c === 'number') track.after = c;
    // before (70a96fe4): if (track.afterUntil && Date.now() >= track.afterUntil) track.afterReady = true;
    if (track.afterUntil && Date.now() >= track.afterUntil) {
      track.afterReady = true;
      settleReply();
    }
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
    notePower(body);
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

  // before (70a96fe4): function delay() { return streaming ? 1000 : 2000; }
  function delay() {
    if (streaming) return 1000;
    if (track.afterUntil && !track.afterReady) return 1000;
    return 2000;
  }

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
    if (energy.open && !energy.saved) {
      track.afterReady = true;
      settleReply();
    }
    generation += 1;
    streaming = true;
    track.before = pickC(last);
    track.peak = track.before;
    track.after = null;
    track.afterUntil = 0;
    track.afterReady = false;
    energy.open = true;
    energy.saved = false;
    energy.startAt = Date.now();
    // before (79454de3): energy.words = promptWords();
    energy.words = '';
    energy.wordsReady = false;
    energy.wordsPromise = promptWords();
    energy.kind = '';
    energy.samples = [];
    energy.joules = null;
    energy.source = '';
    energy.tokens = null;
    energy.seconds = null;
    energy.tps = null;
    energy.local = null;
    energy.stopped = false;
    var first = powerPoint(last, energy.startAt);
    if (first) {
      energy.kind = first.kind;
      energy.samples.push(first);
      energy.source = first.source;
    }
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
    if (energy.open) {
      var endAt = Date.now();
      energy.seconds = (endAt - energy.startAt) / 1000;
      var attempt = readAttempt(energy.startAt);
      if (attempt) {
        var timing = attempt.ollamaTiming || {};
        if (typeof timing.eval_count === 'number' && isFinite(timing.eval_count) && timing.eval_count >= 0) energy.tokens = timing.eval_count;
        if (attempt.isLocal === true || attempt.isLocal === false) energy.local = attempt.isLocal;
        if (attempt.error === 'stopped') energy.stopped = true;
        if (typeof energy.tokens === 'number' && energy.seconds > 0) energy.tps = energy.tokens / energy.seconds;
      }
    }
    render();
    arm();
    root.setTimeout(function () {
      if (gen !== generation) return;
      if (track.afterUntil && Date.now() >= track.afterUntil) {
        track.afterReady = true;
        settleReply();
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
    liftChipIfNeeded(chip);
  }

  function nudgeChip() {
    placeChip();
    if (root.requestAnimationFrame) root.requestAnimationFrame(function () { placeChip(); });
  }

  function watchRow() {
    if (!doc || typeof root.MutationObserver !== 'function') return;
    var row = doc.querySelector('#tab-chat .chat-input-row');
    if (!row || row.__flTempWatch) return;
    row.__flTempWatch = true;
    var obs = new root.MutationObserver(function () { placeChip(); });
    obs.observe(row, { childList: true });
    if (typeof root.ResizeObserver === 'function') {
      var rowSize = new root.ResizeObserver(function () { placeChip(); });
      rowSize.observe(row);
    }
    var tab = doc.getElementById('tab-chat');
    if (tab) {
      var tabObs = new root.MutationObserver(function () {
        if (chatOn()) { start(); nudgeChip(); }
        else stop();
      });
      tabObs.observe(tab, { attributes: true, attributeFilter: ['class'] });
    }
    var banner = doc.getElementById('aiSetupBanner');
    if (banner && !banner.__flTempWatch) {
      banner.__flTempWatch = true;
      if (typeof root.ResizeObserver === 'function') {
        var bannerSize = new root.ResizeObserver(function () { nudgeChip(); });
        bannerSize.observe(banner);
      }
      if (typeof root.MutationObserver === 'function') {
        var bannerAttr = new root.MutationObserver(function () { nudgeChip(); });
        bannerAttr.observe(banner, { attributes: true, attributeFilter: ['style', 'class'] });
      }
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
    card.style.maxHeight = 'calc(100vh - 16px)';
    card.style.overflowY = 'auto';
    card.style.overflowX = 'hidden';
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
    line(card, 'flTempCardEnergy', '');
    line(card, 'flTempCardWork', '');
    line(card, 'flTempCardHint', '');
    var recent = doc.createElement('div');
    recent.id = 'flTempCardRecent';
    recent.style.display = 'none';
    recent.style.maxHeight = '88px';
    recent.style.overflowY = 'auto';
    recent.style.margin = '4px 0 0';
    card.appendChild(recent);
    var clear = doc.createElement('button');
    clear.type = 'button';
    clear.id = 'flTempCardClear';
    clear.textContent = 'Clear this list';
    clear.style.display = 'none';
    clear.style.height = '32px';
    clear.style.minHeight = '32px';
    clear.style.maxHeight = '32px';
    clear.style.marginTop = '4px';
    clear.style.padding = '0 10px';
    clear.style.borderRadius = '16px';
    clear.style.border = '1px solid var(--border)';
    clear.style.background = 'transparent';
    clear.style.color = 'var(--text-primary)';
    clear.style.fontFamily = 'var(--font)';
    clear.style.fontSize = '12px';
    clear.style.cursor = 'pointer';
    clear.addEventListener('click', function () {
      listEpoch += 1;
      replies = [];
      saveReplies();
      fillCard();
    });
    card.appendChild(clear);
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

  function findSpot(w, h, cr) {
    var spots = [];
    var lefts = [Math.max(8, Math.min(cr.left, root.innerWidth - w - 8)), 8, Math.max(8, root.innerWidth - w - 8)];
    var y = cr.top - h - 8;
    var guard = 0;
    var li;
    // before (9ab5847b): while (y > 4 && guard < 48) {
    while (y > 4 && guard < 80) {
      for (li = 0; li < lefts.length; li++) spots.push({ left: lefts[li], top: y });
      // before (9ab5847b): y -= 12;
      y -= 8;
      guard += 1;
    }
    var gx;
    var gy;
    // before (9ab5847b): for (gy = 8; gy + h < root.innerHeight - 4; gy += 20) {
    for (gy = 8; gy + h < root.innerHeight - 4; gy += 8) {
      for (li = 0; li < lefts.length; li++) spots.push({ left: lefts[li], top: gy });
      // before (9ab5847b): for (gx = 8; gx + w < root.innerWidth - 4; gx += 36) spots.push({ left: gx, top: gy });
      for (gx = 8; gx + w < root.innerWidth - 4; gx += 16) spots.push({ left: gx, top: gy });
    }
    for (li = 0; li < spots.length; li++) {
      var rect = { left: spots[li].left, top: spots[li].top, right: spots[li].left + w, bottom: spots[li].top + h };
      // before (70a96fe4): if (!hitsControls(rect)) {
      if (!hitsControls(rect)) return rect;
    }
    return null;
  }

  function placeCard(card) {
    var chip = doc.getElementById('flTempChip');
    if (!chip) return false;
    var cr = chip.getBoundingClientRect();
    var w = 200;
    // before (70a96fe4): var h = card.offsetHeight || 150;
    var natural = card.scrollHeight || card.offsetHeight || 150;
    var ceiling = Math.min(natural, Math.max(160, root.innerHeight - 16));
    // before (9ab5847b): var floor = Math.min(148, ceiling);
    var floor = Math.min(96, ceiling);
    var h = ceiling;
    var step = 0;
    // before (9ab5847b): while (step < 16) {
    while (step < 48) {
      if (h < natural) card.style.maxHeight = h + 'px';
      var used = card.offsetHeight || h;
      var spot = findSpot(w, used, cr);
      if (spot) {
        // before (70a96fe4): card.style.left = rect.left + 'px';
        card.style.left = spot.left + 'px';
        // before (70a96fe4): card.style.top = rect.top + 'px';
        card.style.top = spot.top + 'px';
        card.style.display = 'block';
        return true;
      }
      if (h <= floor) break;
      h = Math.max(floor, h - 16);
      step += 1;
    }
    card.style.maxHeight = 'calc(100vh - 16px)';
    return false;
  }

  function cardInMargin(rect) {
    return rect.left >= 4 && rect.top >= 4 && rect.right <= root.innerWidth - 4 && rect.bottom <= root.innerHeight - 4;
  }

  function personTyping() {
    var ae = doc && doc.activeElement;
    if (!ae || ae === doc.body || ae === doc.documentElement) return false;
    if (cardEl && cardEl.contains(ae)) return false;
    if (ae.id === 'chatInput') return true;
    var tag = String(ae.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
    if (ae.isContentEditable) return true;
    return false;
  }

  function focusChip(chip) {
    if (!chip || personTyping()) return;
    try { chip.focus({ preventScroll: true }); } catch (eFocus) {
      try { chip.focus(); } catch (eFocus2) {}
    }
  }

  function rememberPlaced(card) {
    var now = card.getBoundingClientRect();
    placedW = Math.round(now.width);
    placedH = Math.round(now.height);
    placedReady = true;
  }

  function keepCardClear() {
    if (cardPlacing) return;
    if (!cardEl || !cardEl.parentNode) return;
    if (cardEl.getAttribute('data-open') !== '1') return;
    if (cardEl.style.display === 'none' || cardEl.style.visibility === 'hidden') return;
    var rect = cardEl.getBoundingClientRect();
    var w = Math.round(rect.width);
    var h = Math.round(rect.height);
    if (placedReady && Math.abs(placedW - w) < 1 && Math.abs(placedH - h) < 1 && !hitsControls(rect) && cardInMargin(rect)) return;
    cardPlacing = true;
    var scroll = cardEl.scrollTop;
    var focus = doc.activeElement;
    var inside = !!(focus && cardEl.contains(focus));
    cardEl.style.maxHeight = '';
    var ok = placeCard(cardEl);
    if (!ok) {
      var maxH = Math.max(32, root.innerHeight - 16);
      cardEl.style.maxHeight = maxH + 'px';
      cardEl.style.width = '200px';
      var left = parseFloat(cardEl.style.left);
      var top = parseFloat(cardEl.style.top);
      if (!isFinite(left)) left = 8;
      if (!isFinite(top)) top = 8;
      var used = cardEl.offsetHeight || maxH;
      if (left < 4) left = 4;
      if (left + 200 > root.innerWidth - 4) left = Math.max(4, root.innerWidth - 204);
      if (top < 4) top = 4;
      if (top + used > root.innerHeight - 4) top = Math.max(4, root.innerHeight - 4 - used);
      cardEl.style.left = left + 'px';
      cardEl.style.top = top + 'px';
      var again = cardEl.getBoundingClientRect();
      if (hitsControls(again) || !cardInMargin(again)) {
        cardPlacing = false;
        placedReady = false;
        closeCard();
        focusChip(doc.getElementById('flTempChip'));
        return;
      }
    }
    var maxScroll = Math.max(0, cardEl.scrollHeight - cardEl.clientHeight);
    cardEl.scrollTop = Math.max(0, Math.min(scroll, maxScroll));
    if (inside && focus && typeof focus.focus === 'function') {
      try { focus.focus({ preventScroll: true }); } catch (eBack) {}
    }
    rememberPlaced(cardEl);
    cardPlacing = false;
  }

  function watchCard() {
    if (!cardEl || cardEl.__flTempWatch || typeof root.ResizeObserver !== 'function') return;
    cardEl.__flTempWatch = true;
    var obs = new root.ResizeObserver(function () { keepCardClear(); });
    obs.observe(cardEl);
  }

  function clearChipFixed(chip) {
    if (!chip) return;
    chip.style.position = '';
    chip.style.left = '';
    chip.style.top = '';
    chip.style.right = '';
    chip.style.zIndex = '';
    chip.style.width = '';
    chip.style.marginLeft = 'auto';
  }

  function connectBandTop() {
    var nodes = doc.querySelectorAll('button, a');
    var best = 0;
    var i;
    for (i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var node = el;
      var skip = false;
      while (node && node.nodeType === 1) {
        var s = root.getComputedStyle(node);
        if (s.display === 'none' || s.visibility === 'hidden') { skip = true; break; }
        node = node.parentElement;
      }
      if (skip) continue;
      var t = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      if (t.indexOf('Open Connect') !== 0) continue;
      var b = el.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) continue;
      if (b.bottom > best) best = b.bottom;
    }
    return best;
  }

  function findChipSpot(w, h) {
    var connectBottom = connectBandTop();
    var fabTop = root.innerHeight - 8;
    var help = doc.getElementById('quickHelpBtn');
    var music = doc.getElementById('musicToggle');
    if (help && shown(help)) fabTop = Math.min(fabTop, help.getBoundingClientRect().top);
    if (music && shown(music)) fabTop = Math.min(fabTop, music.getBoundingClientRect().top);
    var scans = [];
    // The gap under Open Connect and above ? / ♪ is about 43px. A 32px chip fits with a few px of air, not 8px on both sides.
    if (connectBottom > 0 && fabTop - connectBottom >= h) {
      var yBand = connectBottom + Math.max(2, Math.floor((fabTop - connectBottom - h) / 2));
      if (yBand + h > fabTop - 2) yBand = Math.max(connectBottom + 2, fabTop - 2 - h);
      scans.push([yBand, yBand]);
    }
    // before (9ab5847b): var bandTop = connectBottom > 0 ? Math.max(8, connectBottom + 4) : 8;
    if (connectBottom > 0) {
      var bandTop = Math.max(8, connectBottom + 4);
      var bandBottom = fabTop - 4 - h;
      if (bandBottom >= bandTop) scans.push([bandTop, bandBottom]);
    }
    // Above ? and ♪ before the top corner. The old scan started at y=8 whenever Open Connect was not on screen, so a shown chip landed in the top right.
    var aboveFab = Math.max(8, fabTop - 4 - h);
    scans.push([aboveFab, aboveFab]);
    // before (9ab5847b): scans.push([Math.max(8, root.innerHeight - h - 80), Math.max(8, root.innerHeight - h - 8)]);
    var lowTop = Math.max(8, root.innerHeight - h - 80);
    var lowBot = Math.max(lowTop, root.innerHeight - h - 8);
    scans.push([lowTop, lowBot]);
    // before (9ab5847b): scans.push([8, Math.max(8, root.innerHeight - h - 8)]);
    scans.push([8, Math.max(8, aboveFab)]);
    var s;
    var y;
    var x;
    for (s = 0; s < scans.length; s++) {
      var y0 = scans[s][0];
      var y1 = scans[s][1];
      var prefer = Math.max(8, root.innerWidth - w - 16);
      for (y = y0; y <= y1; y += 8) {
        var prefs = [prefer, 8];
        var p;
        for (p = 0; p < prefs.length; p++) {
          var left = prefs[p];
          var rect = { left: left, top: y, right: left + w, bottom: y + h };
          if (!hitsControls(rect)) return { left: left, top: y };
        }
        for (x = 8; x + w < root.innerWidth - 4; x += 28) {
          var r2 = { left: x, top: y, right: x + w, bottom: y + h };
          if (!hitsControls(r2)) return { left: x, top: y };
        }
      }
    }
    return null;
  }

  function liftChipIfNeeded(chip) {
    if (chipPlacing) return;
    if (!chip || hidden() || chip.style.display === 'none') {
      if (chip) clearChipFixed(chip);
      return;
    }
    if (chip.style.whiteSpace === 'normal') return;
    if (root.innerWidth < 601) {
      clearChipFixed(chip);
      return;
    }
    chipPlacing = true;
    var wasFixed = chip.style.position === 'fixed';
    var savedLeft = chip.style.left;
    var savedTop = chip.style.top;
    var savedZ = chip.style.zIndex;
    var savedW = chip.style.width;
    if (wasFixed) {
      chip.style.position = '';
      chip.style.left = '';
      chip.style.top = '';
      chip.style.zIndex = '';
      chip.style.width = '';
      chip.style.marginLeft = 'auto';
    }
    var rowRect = chip.getBoundingClientRect();
    var inView = rowRect.width >= 1 && rowRect.height >= 1 && rowRect.top >= 0 && rowRect.left >= 0 && rowRect.bottom <= root.innerHeight && rowRect.right <= root.innerWidth;
    if (inView || !(rowRect.bottom > root.innerHeight)) {
      chipPlacing = false;
      return;
    }
    var w = Math.ceil(rowRect.width) || 70;
    var spot = findChipSpot(w, 32);
    if (!spot) {
      if (wasFixed) {
        chip.style.position = 'fixed';
        chip.style.left = savedLeft;
        chip.style.top = savedTop;
        chip.style.zIndex = savedZ;
        chip.style.width = savedW;
        chip.style.marginLeft = '0';
      }
      chipPlacing = false;
      return;
    }
    chip.style.position = 'fixed';
    chip.style.left = spot.left + 'px';
    chip.style.top = spot.top + 'px';
    chip.style.right = 'auto';
    chip.style.zIndex = '70';
    chip.style.marginLeft = '0';
    chip.style.width = w + 'px';
    chip.style.height = '32px';
    chip.style.minHeight = '32px';
    chip.style.maxHeight = '32px';
    chipPlacing = false;
    if (connectBandTop() === 0) {
      var tries = (chip.__flBandTries || 0) + 1;
      chip.__flBandTries = tries;
      if (tries <= 8) root.setTimeout(function () { placeChip(); }, 200);
    } else {
      chip.__flBandTries = 0;
    }
  }

  function fillCard() {
    if (!cardEl) return;
    var before = doc.getElementById('flTempCardBefore');
    var peak = doc.getElementById('flTempCardPeak');
    var after = doc.getElementById('flTempCardAfter');
    var source = doc.getElementById('flTempCardSource');
    var note = doc.getElementById('flTempCardNote');
    var energyLine = doc.getElementById('flTempCardEnergy');
    var workLine = doc.getElementById('flTempCardWork');
    var hint = doc.getElementById('flTempCardHint');
    var recent = doc.getElementById('flTempCardRecent');
    var clear = doc.getElementById('flTempCardClear');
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
      put(energyLine, '');
      put(workLine, '');
      put(hint, '');
    } else {
      put(before, track.before !== null ? ('Before ' + fmt(track.before)) : 'Before not read yet');
      put(peak, track.peak !== null ? ('Peak ' + fmt(track.peak)) : 'Peak not read yet');
      put(after, (track.afterReady && track.after !== null) ? ('After ' + fmt(track.after)) : 'After not read yet');
      put(source, sourceLabel(last) || '');
      put(note, (mode === 'empty' && last) ? safeNote(last.note) : '');
      put(energyLine, energyLineText());
      put(workLine, workLineText());
      put(hint, hintText());
    }
    renderRecent(recent);
    if (clear) clear.style.display = replies.length ? 'inline-block' : 'none';
    if (unit) {
      unit.textContent = unitF() ? '\u00b0C' : '\u00b0F';
      unit.setAttribute('aria-label', unitF() ? 'Show degrees Celsius' : 'Show degrees Fahrenheit');
    }
    if (canvas && canvas.getContext) drawSpark(canvas);
    if (cardEl && cardEl.getAttribute('data-open') === '1') keepCardClear();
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
    clearChipFixed(chip);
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
      if (energyLineText()) bits.push(energyLineText());
      if (workLineText()) bits.push(workLineText());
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
    watchCard();
    cardEl.setAttribute('data-open', '1');
    cardEl.style.display = 'block';
    cardEl.style.visibility = 'hidden';
    fillCard();
    var chip = doc.getElementById('flTempChip');
    if (placeCard(cardEl)) {
      cardEl.style.visibility = 'visible';
      rememberPlaced(cardEl);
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
    placedReady = false;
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

  function dash() { return '\u2014'; }

  function round1(n) {
    return (Math.round(n * 10) / 10).toFixed(1);
  }

  function formatJ(joules) {
    if (joules >= 1000) return (Math.round((joules / 3600) * 100) / 100).toFixed(2) + ' Wh';
    if (joules >= 10) return String(Math.round(joules)) + ' J';
    return round1(joules) + ' J';
  }

  function safeLabel(s) {
    s = String(s || '');
    if (!s || s.length > 80) return '';
    if (/[\\/<>]/.test(s)) return '';
    if (!/^[\w .,'\u2019:+\u00b7-]+$/.test(s)) return '';
    return s;
  }

  function shortenWords(text) {
    var words = String(text || '').trim().split(/\s+/).slice(0, 5).join(' ');
    if (words === '') return '';
    if (words.length > 40) words = words.slice(0, 40);
    return words;
  }
  function promptWords() {
    var hist;
    try { hist = root.state && root.state.chatHistory; } catch (e) { hist = null; }
    if (!hist || !hist.length) return Promise.resolve('');
    var i;
    var msg = '';
    for (i = hist.length - 1; i >= 0; i--) {
      if (hist[i] && hist[i].role === 'user' && typeof hist[i].content === 'string') {
        msg = hist[i].content;
        break;
      }
    }
    if (!msg) return Promise.resolve('');
    if (!root.FLMemoryFile || typeof root.FLMemoryFile.hideChatKeys !== 'function') {
      return Promise.resolve(WORDS_FALLBACK);
    }
    return root.FLMemoryFile.hideChatKeys(msg).then(function (hidden) {
      var text = typeof hidden === 'string' ? hidden : '';
      return shortenWords(text);
    }, function () {
      return WORDS_FALLBACK;
    });
  }

  function powerPoint(body, now) {
    if (!body) return null;
    var p = body.power;
    if (p && typeof p.watts === 'number' && isFinite(p.watts) && p.watts > 0 && p.watts < 1000) {
      return { t: now, kind: 'power', w: p.watts, source: safeLabel(p.label) || '' };
    }
    var e = body.energy;
    if (e && e.source === 'rapl' && typeof e.joules === 'number' && isFinite(e.joules) && e.joules >= 0) {
      var range = (typeof e.rangeJoules === 'number' && isFinite(e.rangeJoules) && e.rangeJoules > 0) ? e.rangeJoules : 0;
      return { t: now, kind: 'rapl', j: e.joules, range: range, source: safeLabel(e.label) || 'CPU package \u00b7 RAPL' };
    }
    return null;
  }

  function notePower(body) {
    if (!energy.open || energy.saved) return;
    var point = powerPoint(body, Date.now());
    if (!point) return;
    if (!energy.kind) energy.kind = point.kind;
    if (point.kind !== energy.kind) return;
    var prev = energy.samples.length ? energy.samples[energy.samples.length - 1] : null;
    if (prev && point.t <= prev.t) point.t = prev.t + 1;
    if (prev && point.t - prev.t < 200) return;
    energy.samples.push(point);
    if (point.source) energy.source = point.source;
  }

  function integratePower(samples) {
    if (!samples || samples.length < 3) return null;
    var joules = 0;
    var i;
    for (i = 1; i < samples.length; i++) {
      var dt = (samples[i].t - samples[i - 1].t) / 1000;
      if (!(dt > 0) || dt > 3) return null;
      joules += ((samples[i - 1].w + samples[i].w) / 2) * dt;
    }
    if (!isFinite(joules) || joules < 0) return null;
    return joules;
  }

  function integrateRapl(samples) {
    if (!samples || samples.length < 3) return null;
    var i;
    for (i = 1; i < samples.length; i++) {
      var dt = (samples[i].t - samples[i - 1].t) / 1000;
      if (!(dt > 0) || dt > 3) return null;
    }
    var diff = samples[samples.length - 1].j - samples[0].j;
    if (diff < 0) {
      var range = samples[samples.length - 1].range;
      if (!(range > 0)) return null;
      diff += range;
    }
    if (!isFinite(diff) || diff < 0) return null;
    return diff;
  }

  function readAttempt(startAt) {
    var ring;
    try {
      ring = root.FLSignalReport && root.FLSignalReport._internal && root.FLSignalReport._internal.attempts;
    } catch (e) { ring = null; }
    if (!ring || !ring.length) return null;
    var lastAttempt = ring[ring.length - 1];
    if (!lastAttempt || typeof lastAttempt.ts !== 'number' || lastAttempt.ts < startAt) return null;
    return lastAttempt;
  }

  function rowForStore() {
    return {
      at: energy.startAt,
      // before (79454de3): words: String(energy.words || '').slice(0, 40),
      words: energy.wordsReady === false ? WORDS_FALLBACK : String(energy.words || '').slice(0, WORDS_LIMIT),
      joules: typeof energy.joules === 'number' ? energy.joules : null,
      energySource: String(energy.source || '').slice(0, 80),
      peakC: typeof track.peak === 'number' ? track.peak : null,
      tokens: typeof energy.tokens === 'number' ? energy.tokens : null,
      seconds: typeof energy.seconds === 'number' ? energy.seconds : null,
      tokensPerSec: typeof energy.tps === 'number' ? energy.tps : null,
      local: energy.local === true ? true : (energy.local === false ? false : null),
      stopped: energy.stopped === true
    };
  }

  function saveReplies() {
    var out = [];
    var i;
    for (i = 0; i < replies.length && i < 10; i++) {
      var row = replies[i];
      out.push({
        at: typeof row.at === 'number' ? row.at : 0,
        // before (79454de3): words: String(row.words || '').slice(0, 40),
        words: row.wordsReady === false ? WORDS_FALLBACK : String(row.words || '').slice(0, WORDS_LIMIT),
        joules: typeof row.joules === 'number' ? row.joules : null,
        energySource: String(row.energySource || '').slice(0, 80),
        peakC: typeof row.peakC === 'number' ? row.peakC : null,
        tokens: typeof row.tokens === 'number' ? row.tokens : null,
        seconds: typeof row.seconds === 'number' ? row.seconds : null,
        tokensPerSec: typeof row.tokensPerSec === 'number' ? row.tokensPerSec : null,
        local: row.local === true ? true : (row.local === false ? false : null),
        stopped: row.stopped === true
      });
    }
    lsSet(REPLIES, JSON.stringify(out));
  }

  function loadReplies() {
    var raw = lsGet(REPLIES);
    if (!raw) return [];
    try {
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      var out = [];
      arr.slice(0, 10).forEach(function (row) {
        if (!row || typeof row !== 'object') return;
        out.push({
          at: typeof row.at === 'number' ? row.at : 0,
          // before (79454de3): words: typeof row.words === 'string' ? row.words.slice(0, 40) : '',
          words: typeof row.words === 'string' ? row.words.slice(0, WORDS_LIMIT) : '',
          joules: typeof row.joules === 'number' && isFinite(row.joules) ? row.joules : null,
          energySource: typeof row.energySource === 'string' ? row.energySource.slice(0, 80) : '',
          peakC: typeof row.peakC === 'number' && isFinite(row.peakC) ? row.peakC : null,
          tokens: typeof row.tokens === 'number' && isFinite(row.tokens) ? row.tokens : null,
          seconds: typeof row.seconds === 'number' && isFinite(row.seconds) ? row.seconds : null,
          tokensPerSec: typeof row.tokensPerSec === 'number' && isFinite(row.tokensPerSec) ? row.tokensPerSec : null,
          local: row.local === true ? true : (row.local === false ? false : null),
          stopped: row.stopped === true
        });
      });
      return out;
    } catch (eLoad) { return []; }
  }

  function insertReply(row) {
    var placed = false;
    var i;
    for (i = 0; i < replies.length; i++) {
      if ((replies[i].seq || 0) < row.seq) {
        replies.splice(i, 0, row);
        placed = true;
        break;
      }
    }
    if (!placed) replies.push(row);
    if (replies.length > 10) replies = replies.slice(0, 10);
  }
  function settleReply() {
    if (!energy.open || energy.saved) return;
    if (!track.afterReady) return;
    energy.saved = true;
    var joules = null;
    if (energy.kind === 'power') joules = integratePower(energy.samples);
    else if (energy.kind === 'rapl') joules = integrateRapl(energy.samples);
    energy.joules = joules;
    if (joules === null) energy.source = '';
    // before (79454de3): replies.unshift(rowForStore());
    // before (79454de3): if (replies.length > 10) replies = replies.slice(0, 10);
    // before (79454de3): saveReplies();
    var epoch = listEpoch;
    var seq = ++replySeq;
    var pending = energy.wordsPromise || Promise.resolve(WORDS_FALLBACK);
    var row = {
      seq: seq,
      at: energy.startAt,
      words: '',
      wordsReady: false,
      joules: typeof joules === 'number' ? joules : null,
      energySource: String(energy.source || '').slice(0, 80),
      peakC: typeof track.peak === 'number' ? track.peak : null,
      tokens: typeof energy.tokens === 'number' ? energy.tokens : null,
      seconds: typeof energy.seconds === 'number' ? energy.seconds : null,
      tokensPerSec: typeof energy.tps === 'number' ? energy.tps : null,
      local: energy.local === true ? true : (energy.local === false ? false : null),
      stopped: energy.stopped === true
    };
    Promise.resolve(pending).then(function (words) {
      if (epoch !== listEpoch) return;
      row.words = typeof words === 'string' ? words : WORDS_FALLBACK;
      row.wordsReady = true;
      insertReply(row);
      saveReplies();
      fillCard();
    }, function () {
      if (epoch !== listEpoch) return;
      row.words = WORDS_FALLBACK;
      row.wordsReady = true;
      insertReply(row);
      saveReplies();
      fillCard();
    });
  }

  function energyLineText() {
    if (!energy.saved) return '';
    if (typeof energy.joules !== 'number') return 'Energy not readable on this computer';
    var text = 'This reply: ' + formatJ(energy.joules) + ' \u00b7 this computer';
    if (energy.source) text += ' \u00b7 ' + energy.source;
    return text;
  }

  function workLineText() {
    if (!energy.saved) return '';
    var parts = [];
    if (typeof energy.tokens === 'number') parts.push(Math.round(energy.tokens) + ' tokens');
    if (typeof energy.seconds === 'number') parts.push(round1(energy.seconds) + ' s');
    if (typeof energy.tps === 'number') parts.push(round1(energy.tps) + ' tokens/s');
    if (energy.local === false) parts.push('the mind ran elsewhere');
    if (energy.stopped) parts.push('stopped');
    return parts.join(' \u00b7 ');
  }

  function hintText() {
    var mac = last && last.macmon;
    if (!mac || mac.installed !== false) return '';
    if (mac.hint !== 'brew install macmon') return '';
    return 'For CPU and GPU degrees and energy on this Mac, install macmon: brew install macmon';
  }

  function rowText(row) {
    var parts = [];
    // before (79454de3): parts.push(row.words || dash());
    parts.push(row.wordsReady === false ? (row.wordsShown || WORDS_PENDING) : (row.words || dash()));
    parts.push(typeof row.joules === 'number' ? formatJ(row.joules) : dash());
    parts.push(typeof row.peakC === 'number' ? fmt(row.peakC) : dash());
    parts.push(typeof row.tokens === 'number' ? (Math.round(row.tokens) + ' tokens') : dash());
    parts.push(typeof row.seconds === 'number' ? (round1(row.seconds) + ' s') : dash());
    if (row.stopped) parts.push('stopped');
    return parts.join(' \u00b7 ');
  }

  function renderRecent(host) {
    if (!host) return;
    while (host.firstChild) host.removeChild(host.firstChild);
    if (!replies.length) {
      host.style.display = 'none';
      return;
    }
    host.style.display = 'block';
    var anyJ = false;
    var maxJ = 0;
    var maxT = 0;
    var i;
    for (i = 0; i < replies.length; i++) {
      var row = replies[i];
      if (typeof row.joules === 'number') {
        anyJ = true;
        if (row.joules > maxJ) maxJ = row.joules;
      }
      if (typeof row.seconds === 'number' && row.seconds > maxT) maxT = row.seconds;
    }
    if (!anyJ) {
      var note = doc.createElement('p');
      note.style.margin = '0';
      note.style.fontSize = '11px';
      note.style.lineHeight = '1.3';
      note.textContent = 'bars show time';
      host.appendChild(note);
    }
    for (i = 0; i < replies.length; i++) {
      var item = replies[i];
      var wrap = doc.createElement('div');
      wrap.style.marginTop = '4px';
      var text = doc.createElement('div');
      text.style.fontSize = '11px';
      text.style.lineHeight = '1.3';
      text.style.wordBreak = 'break-word';
      text.textContent = rowText(item);
      var trackBar = doc.createElement('div');
      trackBar.style.height = '3px';
      trackBar.style.marginTop = '2px';
      trackBar.style.borderRadius = '2px';
      trackBar.style.background = 'rgba(212, 160, 23, 0.28)';
      var fill = doc.createElement('div');
      fill.style.height = '3px';
      fill.style.borderRadius = '2px';
      fill.style.background = 'rgba(212, 160, 23, 0.95)';
      var share = 0;
      if (anyJ && maxJ > 0 && typeof item.joules === 'number' && item.joules > 0) share = item.joules / maxJ;
      else if (!anyJ && maxT > 0 && typeof item.seconds === 'number' && item.seconds > 0) share = item.seconds / maxT;
      fill.style.width = Math.max(0, Math.min(100, Math.round(share * 100))) + '%';
      trackBar.appendChild(fill);
      wrap.appendChild(text);
      wrap.appendChild(trackBar);
      host.appendChild(wrap);
    }
  }

  function veilStoredWords() {
    var i;
    for (i = 0; i < replies.length; i++) {
      (function (row) {
        var raw = row.words;
        var epoch = listEpoch;
        row.words = '';
        row.wordsReady = false;
        row.wordsShown = WORDS_PENDING;
        var pending;
        if (!root.FLMemoryFile || typeof root.FLMemoryFile.hideOldEnergyWords !== 'function') {
          pending = Promise.reject(new Error('Key hiding could not load. Nothing was written.'));
        } else {
          pending = root.FLMemoryFile.hideOldEnergyWords(raw);
        }
        Promise.resolve(pending).then(function (hidden) {
          if (epoch !== listEpoch) return;
          if (replies.indexOf(row) < 0) return;
          row.words = typeof hidden === 'string' ? hidden : WORDS_FALLBACK;
          row.wordsReady = true;
          row.wordsShown = row.words;
          fillCard();
        }, function () {
          if (epoch !== listEpoch) return;
          if (replies.indexOf(row) < 0) return;
          row.words = WORDS_FALLBACK;
          row.wordsReady = true;
          row.wordsShown = row.words;
          fillCard();
        });
      })(replies[i]);
    }
  }

  function boot() {
    if (!doc) return;
    if (booted) { placeChip(); return; }
    booted = true;
    replies = loadReplies();
    veilStoredWords();
    placeChip();
    watchRow();
    root.addEventListener('resize', function () {
      placedReady = false;
      keepCardClear();
      placeChip();
    });
    root.addEventListener('scroll', function () { placeChip(); }, true);
    if (doc) doc.addEventListener('scroll', function () { placeChip(); }, true);
    mountSettings();
    listenBus();
    if (root.LatticeEvents && typeof root.LatticeEvents.on === 'function') {
      root.LatticeEvents.on('tabVisible:chat', function () {
        var chip = doc.getElementById('flTempChip');
        if (chip) chip.__flBandTries = 0;
        nudgeChip();
        root.setTimeout(function () {
          if (chip) chip.__flBandTries = 0;
          if (chatOn()) placeChip();
        }, 320);
      });
    }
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
