// before (c29822f2): // Chat polish v0.1. Display helpers for the banner and the transcript.
// Chat polish v0.1. Display helpers for the banner, the toast, and the transcript.
// The connect door, the dismiss flags, and the reply text stay as they are.
(function (root) {
  'use strict';

  function consentDelay(fails) {
    var n = fails || 0;
    if (n < 3) return 8000;
    var ms = 8000 * Math.pow(2, n - 3);
    if (ms > 120000) ms = 120000;
    return ms;
  }

  function statusReadsConnected() {
    var badge = root.document && root.document.getElementById('ollamaStatusBadge');
    var text = badge && badge.textContent ? String(badge.textContent) : '';
    if (text.indexOf(' connected') !== -1) return true;
    var status = root.document && root.document.getElementById('statusText');
    var line = status && status.textContent ? String(status.textContent) : '';
    if (line.indexOf('Connected') === 0 || line.indexOf('Connected ') !== -1) return true;
    return false;
  }

  function hideFoundMind() {
    var doc = root.document;
    if (!doc) return;
    var connected = statusReadsConnected();
    var banner = doc.getElementById('ollamaSuggestBanner');
    var setup = doc.getElementById('aiSetupBanner');
    if (connected) {
      // before (c29822f2): if (!statusReadsConnected()) return;
      // before (c29822f2): var banner = root.document && root.document.getElementById('ollamaSuggestBanner');
      // before (c29822f2): if (!banner || !banner.classList) return;
      // before (c29822f2): if (banner.classList.contains('show')) banner.classList.remove('show');
      if (banner && banner.classList && banner.classList.contains('show')) banner.classList.remove('show');
      if (setup && setup.classList && !setup.classList.contains('fl-polish-setup-hide')) setup.classList.add('fl-polish-setup-hide');
    } else if (setup && setup.classList && setup.classList.contains('fl-polish-setup-hide')) {
      setup.classList.remove('fl-polish-setup-hide');
    }
  }

  function watchFoundMind() {
    var doc = root.document;
    if (!doc) return;
    hideFoundMind();
    var badge = doc.getElementById('ollamaStatusBadge');
    var status = doc.getElementById('statusText');
    var setup = doc.getElementById('aiSetupBanner');
    if (root.MutationObserver) {
      var obs = new MutationObserver(hideFoundMind);
      if (badge) obs.observe(badge, { childList: true, characterData: true, subtree: true });
      if (status) obs.observe(status, { childList: true, characterData: true, subtree: true });
      if (setup) obs.observe(setup, { attributes: true, attributeFilter: ['class', 'style'] });
    }
  }

  function typing() {
    var doc = root.document;
    var input = doc && doc.getElementById('chatInput');
    return !!(input && doc.activeElement === input);
  }

  function newestNode(box) {
    if (!box || !box.querySelectorAll) return box && box.lastElementChild ? box.lastElementChild : null;
    var nodes = box.querySelectorAll('.chat-message.assistant');
    if (nodes && nodes.length) return nodes[nodes.length - 1];
    return box.lastElementChild || null;
  }

  function readingOlder(box) {
    if (!box) return false;
    // before (c29822f2): return box.scrollHeight - box.scrollTop - box.clientHeight > 120;
    if (!root._flPolishUserLeft) return false;
    var last = newestNode(box);
    if (last && last.getBoundingClientRect && root.innerHeight) {
      var rect = last.getBoundingClientRect();
      if (rect.bottom > 24 && rect.top < root.innerHeight - 24) return false;
    }
    return true;
  }

  function noteUserScroll(box) {
    if (root._flPolishScrolling || !box) return;
    var last = newestNode(box);
    if (last && last.getBoundingClientRect && root.innerHeight) {
      var rect = last.getBoundingClientRect();
      var visible = rect.bottom > 24 && rect.top < root.innerHeight - 24;
      root._flPolishUserLeft = !visible;
      return;
    }
    var fromBottom = box.scrollHeight - box.scrollTop - box.clientHeight;
    root._flPolishUserLeft = box.scrollTop > 8 && fromBottom > 120;
  }

  function scrollBoxToEnd(box) {
    if (!box || box.scrollHeight <= box.clientHeight + 4 || typeof box.scrollTop !== 'number') return;
    var prev = box.style ? box.style.scrollBehavior : '';
    if (box.style) box.style.scrollBehavior = 'auto';
    box.scrollTop = box.scrollHeight;
    if (box.style) box.style.scrollBehavior = prev;
  }

  function scrollWindowTo(y) {
    var doc = root.document;
    var el = doc && doc.documentElement;
    var prev = el && el.style ? el.style.scrollBehavior : '';
    if (el && el.style) el.style.scrollBehavior = 'auto';
    if (root.scrollTo) {
      try { root.scrollTo(0, y); }
      catch (eScroll) { if (root.scrollBy) root.scrollBy(0, y - (root.scrollY || 0)); }
    } else if (root.scrollBy) root.scrollBy(0, y - (root.scrollY || 0));
    if (el && el.style) el.style.scrollBehavior = prev;
  }

  function revealReplyTop(box, last) {
    if (!box || !last || typeof last.offsetTop !== 'number') return;
    if (typeof box.scrollTop !== 'number' || !box.getBoundingClientRect || !last.getBoundingClientRect) return;
    var msg = last.getBoundingClientRect();
    var host = box.getBoundingClientRect();
    if (!msg || !host || msg.height <= host.height + 4) return;
    if (msg.top >= host.top - 2) return;
    var prev = box.style ? box.style.scrollBehavior : '';
    if (box.style) box.style.scrollBehavior = 'auto';
    box.scrollTop = last.offsetTop;
    if (box.style) box.style.scrollBehavior = prev;
  }

  function followNewest(box) {
    var doc = root.document;
    var last = newestNode(box);
    if (!last) return;
    root._flPolishScrolling = true;
    scrollBoxToEnd(box);
    var row = doc && doc.querySelector ? doc.querySelector('#tab-chat .chat-input-row') : null;
    var rowPos = '';
    if (row && root.getComputedStyle) {
      try { rowPos = root.getComputedStyle(row).position || ''; } catch (ePos) { rowPos = ''; }
    }
    // A fixed composer stays put, so the page can move the tail up to it.
    // An in-flow composer moves with the page, so the page scroll sits that row on screen.
    if (!row || rowPos === 'fixed') {
      if (last.scrollIntoView) {
        var prevBox = box.style ? box.style.scrollBehavior : '';
        var page = doc && doc.documentElement;
        var prevPage = page && page.style ? page.style.scrollBehavior : '';
        if (box.style) box.style.scrollBehavior = 'auto';
        if (page && page.style) page.style.scrollBehavior = 'auto';
        try { last.scrollIntoView({ behavior: 'auto', block: 'end' }); }
        catch (e1) { try { last.scrollIntoView(false); } catch (e2) {} }
        if (box.style) box.style.scrollBehavior = prevBox;
        if (page && page.style) page.style.scrollBehavior = prevPage;
      }
      var limit = (root.innerHeight || 0) - 8;
      if (row && row.getBoundingClientRect && rowPos === 'fixed') {
        var rowRect = row.getBoundingClientRect();
        if (rowRect.height > 20 && rowRect.top > 40) limit = Math.min(limit, rowRect.top - 12);
      }
      var anchor = last;
      if (last.querySelectorAll) {
        var buttons = last.querySelectorAll('button');
        if (buttons && buttons.length) anchor = buttons[buttons.length - 1];
      }
      if (anchor.getBoundingClientRect) {
        var rect = anchor.getBoundingClientRect();
        var boxRect = box.getBoundingClientRect ? box.getBoundingClientRect() : null;
        var visibleBottom = rect.bottom;
        if (boxRect && boxRect.bottom < visibleBottom) visibleBottom = boxRect.bottom;
        if (visibleBottom > limit + 1) {
          var delta = visibleBottom - limit;
          if (typeof box.scrollTop === 'number' && box.scrollHeight > box.clientHeight + 4) {
            var prevScroll = box.style ? box.style.scrollBehavior : '';
            if (box.style) box.style.scrollBehavior = 'auto';
            box.scrollTop += delta;
            if (box.style) box.style.scrollBehavior = prevScroll;
          }
          scrollWindowTo((root.scrollY || 0) + delta);
        }
      }
    } else if (row.getBoundingClientRect) {
      var rel = row.getBoundingClientRect();
      var floor = (root.innerHeight || 0) - 8;
      var nav = doc.getElementById ? doc.getElementById('flMobileNav') : null;
      if (nav && nav.getBoundingClientRect) {
        var navRect = nav.getBoundingClientRect();
        if (navRect.height > 20 && navRect.top > 40) floor = Math.min(floor, navRect.top - 8);
      }
      if (rel.height > 20 && Math.abs(rel.bottom - floor) > 4) scrollWindowTo((root.scrollY || 0) + (rel.bottom - floor));
    }
    revealReplyTop(box, last);
    if (root.setTimeout) root.setTimeout(function () { root._flPolishScrolling = false; }, 450);
    else root._flPolishScrolling = false;
  }

  function revealReply() {
    var doc = root.document;
    if (!doc) return;
    var box = doc.getElementById('chatMessages');
    if (!box) return;
    if (root.state && root.state.isStreaming) {
      root._flPolishWasStreaming = true;
      return;
    }
    if (!root._flPolishWasStreaming && !root._flPolishReplyReady) return;
    root._flPolishWasStreaming = false;
    root._flPolishReplyReady = false;
    if (typing()) return;
    if (readingOlder(box)) return;
    // before (c29822f2): function boxInView(box) {
    // before (c29822f2): if (!box || !box.getBoundingClientRect) return true;
    // before (c29822f2): var rect = box.getBoundingClientRect();
    // before (c29822f2): var height = root.innerHeight || 0;
    // before (c29822f2): return rect.top >= 0 && rect.bottom <= height && rect.bottom > 0;
    // before (c29822f2): if (boxInView(box)) return;
    // before (c29822f2): var nodes = box.querySelectorAll ? box.querySelectorAll('.chat-message.assistant') : [];
    // before (c29822f2): var last = nodes && nodes.length ? nodes[nodes.length - 1] : null;
    // before (c29822f2): if (!last && box.lastElementChild) last = box.lastElementChild;
    // before (c29822f2): if (last && last.scrollIntoView) {
    // before (c29822f2): try { last.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    // before (c29822f2): catch (e) { last.scrollIntoView(false); }
    followNewest(box);
    schedulePlace();
  }

  function overlaps(a, b, pad) {
    if (!a || !b) return false;
    if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
    var p = pad || 0;
    return a.left < b.right + p && a.right > b.left - p && a.top < b.bottom + p && a.bottom > b.top - p;
  }

  function chooseToastTop(view) {
    var height = view.toastH || 44;
    var width = view.toastW || 180;
    var vw = view.vw || 390;
    var vh = view.vh || 800;
    var left = Math.max(8, (vw - width) / 2);
    var hard = [];
    var soft = [];
    var blocks = view.blocks || [];
    var i;
    for (i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      if (!block || !block.rect || block.rect.width <= 0 || block.rect.height <= 0) continue;
      if (block.hard) hard.push(block.rect);
      else soft.push(block.rect);
    }
    function toastAt(top) {
      return { left: left, right: left + width, top: top, bottom: top + height, width: width, height: height };
    }
    function hits(top, list, pad) {
      var rect = toastAt(top);
      var n;
      for (n = 0; n < list.length; n++) {
        if (overlaps(rect, list[n], pad)) return true;
      }
      return false;
    }
    var best = null;
    var y;
    for (y = vh - height - 4; y >= 4; y -= 4) {
      if (hits(y, hard, 6)) continue;
      var penalty = hits(y, soft, 0) ? (vh + 1000) : 0;
      var score = penalty - y;
      if (!best || score < best.score) best = { top: y, score: score };
    }
    // before (37b1a60e): return best ? best.top : 4;
    // before (d18e512c): if (!best) return view.hold ? null : 4;
    if (!best) return null;
    return best.top;
  }

  function liveRect(el) {
    if (!el || !el.getBoundingClientRect) return null;
    var rect = el.getBoundingClientRect();
    if (!rect || rect.width < 2 || rect.height < 2) return null;
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
  }

  function clipTo(rect, clip) {
    if (!rect) return null;
    if (!clip) return rect;
    var left = Math.max(rect.left, clip.left);
    var top = Math.max(rect.top, clip.top);
    var right = Math.min(rect.right, clip.right);
    var bottom = Math.min(rect.bottom, clip.bottom);
    var width = right - left;
    var height = bottom - top;
    if (width < 2 || height < 2) return null;
    return { left: left, top: top, right: right, bottom: bottom, width: width, height: height };
  }

  function pushBlock(list, el, hard) {
    var rect = liveRect(el);
    if (rect) list.push({ rect: rect, hard: hard });
  }

  function placeToast() {
    var doc = root.document;
    if (!doc || !doc.getElementById) return;
    var toast = doc.getElementById('lwToast');
    if (!toast || !toast.classList || !toast.classList.contains('show')) return;
    if (toast.style) toast.style.visibility = 'hidden';
    var blocks = [];
    pushBlock(blocks, doc.getElementById('chatInput'), true);
    if (doc.querySelector) pushBlock(blocks, doc.querySelector('#tab-chat .chat-input-row'), true);
    pushBlock(blocks, doc.getElementById('flMobileNav'), true);
    pushBlock(blocks, doc.getElementById('flRadioFab'), true);
    pushBlock(blocks, doc.getElementById('quickHelpBtn'), true);
    pushBlock(blocks, doc.getElementById('musicToggle'), true);
    var box = doc.getElementById('chatMessages');
    var boxRect = liveRect(box);
    if (boxRect) blocks.push({ rect: boxRect, hard: true });
    if (box && doc.querySelectorAll) {
      var msgs = doc.querySelectorAll('#chatMessages .chat-message');
      var m;
      for (m = 0; m < msgs.length; m++) {
        var seen = clipTo(liveRect(msgs[m]), boxRect);
        // before (37b1a60e): if (seen) blocks.push({ rect: seen, hard: false });
        // before (d18e512c): if (seen) blocks.push({ rect: seen, hard: (root.innerHeight || 0) <= 520 });
        if (seen) blocks.push({ rect: seen, hard: true });
      }
      // before (37b1a60e): var honest = doc.querySelectorAll('.fl-honest, [data-honest-meaning], [data-honest-keep]');
      // before (37b1a60e): for (m = 0; m < honest.length; m++) pushBlock(blocks, honest[m], false);
      var honest = doc.querySelectorAll('.fl-honest, [data-honest-meaning], [data-honest-keep]');
      for (m = 0; m < honest.length; m++) {
        var node = honest[m];
        var kept = node && node.hasAttribute && node.hasAttribute('data-honest-keep');
        pushBlock(blocks, node, (root.innerHeight || 0) <= 520 || !!kept);
      }
    }
    var top = chooseToastTop({
      vw: root.innerWidth || 390,
      vh: root.innerHeight || 800,
      toastW: toast.offsetWidth || 180,
      toastH: toast.offsetHeight || 44,
      hold: true,
      blocks: blocks
    });
    // before (37b1a60e): toast.style.top = top + 'px';
    // before (37b1a60e): toast.style.bottom = 'auto';
    // before (d18e512c): if (top == null) {
    // before (d18e512c): toast.style.left = '-400px';
    // before (d18e512c): toast.style.top = '0px';
    // before (d18e512c): toast.style.bottom = 'auto';
    // before (d18e512c): return;
    // before (d18e512c): }
    // before (d18e512c): toast.style.left = '';
    // before (d18e512c): toast.style.top = top + 'px';
    // before (d18e512c): toast.style.bottom = 'auto';
    if (top == null) {
      toast.style.left = '-400px';
      toast.style.top = '0px';
      toast.style.bottom = 'auto';
      return;
    }
    toast.style.left = '';
    toast.style.top = top + 'px';
    toast.style.bottom = 'auto';
    if (slotHits(toast, blocks)) {
      toast.style.left = '-400px';
      toast.style.top = '0px';
      toast.style.bottom = 'auto';
      return;
    }
    toast.style.visibility = 'visible';
  }

  function slotHits(toast, blocks) {
    var rect = liveRect(toast);
    if (!rect) return false;
    if (rect.right <= 0 || rect.bottom <= 0) return false;
    var viewW = root.innerWidth || 390;
    var viewH = root.innerHeight || 800;
    if (rect.left >= viewW || rect.top >= viewH) return false;
    var i;
    for (i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      if (!block || !block.hard || !block.rect) continue;
      if (overlaps(rect, block.rect, 0)) return true;
    }
    return false;
  }

  function clearFabs() {
    var doc = root.document;
    if (!doc || !doc.getElementById) return;
    var ids = ['flRadioFab', 'quickHelpBtn', 'musicToggle'];
    var i;
    for (i = 0; i < ids.length; i++) {
      var el = doc.getElementById(ids[i]);
      if (!el || !el.getAttribute || el.getAttribute('data-fl-polish-fab') !== '1') continue;
      el.style.top = '';
      el.style.left = '';
      el.style.right = '';
      el.style.bottom = '';
      el.removeAttribute('data-fl-polish-fab');
    }
  }

  function collectObstacles() {
    var doc = root.document;
    var out = [];
    var selectors = [
      '#chatMessages .chat-message', '#chatInput', '#tab-chat .chat-input-row', '#sendBtn',
      '[data-honest-just]', '#fl-connect-play-toggle', '#chatPresenceToggle',
      '#chatMarketToggle', '#fl-clay-pill', '#flChatPillRow', '#chatFeelMarketBand',
      // before (37b1a60e): '#tab-chat .status-bar', '#ollamaStatusBadge', '#flMobileNav', 'header'
      '#tab-chat .status-bar', '#ollamaStatusBadge', '#flMobileNav', 'header',
      // before (d18e512c): '[data-honest-keep]', '[data-honest-meaning]'
      '[data-honest-keep]', '[data-honest-meaning]', '.suggest-btn'
    ];
    var i;
    for (i = 0; i < selectors.length; i++) {
      if (!doc.querySelectorAll) break;
      var nodes = doc.querySelectorAll(selectors[i]);
      var clip = selectors[i].indexOf('.chat-message') !== -1 ? liveRect(doc.getElementById('chatMessages')) : null;
      var n;
      for (n = 0; n < nodes.length; n++) {
        var rect = clipTo(liveRect(nodes[n]), clip);
        if (rect) out.push(rect);
      }
    }
    var toast = doc.getElementById('lwToast');
    if (toast && toast.classList && toast.classList.contains('show')) {
      var toastRect = liveRect(toast);
      if (toastRect) out.push(toastRect);
    }
    return out;
  }

  function placeFabs() {
    var doc = root.document;
    if (!doc || !doc.getElementById) return;
    var phone = root.matchMedia && root.matchMedia('(max-width: 600px)').matches;
    if (!phone) {
      clearFabs();
      return;
    }
    var ids = ['flRadioFab', 'quickHelpBtn', 'musicToggle'];
    var buttons = [];
    var i;
    for (i = 0; i < ids.length; i++) {
      var el = doc.getElementById(ids[i]);
      if (el) buttons.push(el);
    }
    if (!buttons.length) return;
    var obstacles = collectObstacles();
    var size = 44;
    var vw = root.innerWidth || 390;
    var vh = root.innerHeight || 800;
    var placed = [];
    var y;
    var x;
    var rowEl = doc.querySelector ? doc.querySelector('#tab-chat .chat-input-row') : null;
    var rowRect = liveRect(rowEl);
    var startY = rowRect ? Math.max(8, Math.round(rowRect.top) - size - 8) : (vh - 72 - size);
    for (y = startY; y >= 8; y -= 8) {
      for (x = vw - size - 8; x >= 8; x -= 8) {
        var rect = { left: x, top: y, right: x + size, bottom: y + size, width: size, height: size };
        var blocked = false;
        var k;
        for (k = 0; k < obstacles.length; k++) {
          if (overlaps(rect, obstacles[k], 4)) { blocked = true; break; }
        }
        if (!blocked) {
          for (k = 0; k < placed.length; k++) {
            if (overlaps(rect, placed[k], 6)) { blocked = true; break; }
          }
        }
        if (blocked) continue;
        placed.push(rect);
        if (placed.length === buttons.length) break;
      }
      if (placed.length === buttons.length) break;
    }
    if (placed.length < buttons.length) {
      for (y = vh - size - 8; y >= 8 && placed.length < buttons.length; y -= 8) {
        for (x = vw - size - 8; x >= 8 && placed.length < buttons.length; x -= 8) {
          var rest = { left: x, top: y, right: x + size, bottom: y + size, width: size, height: size };
          var busy = false;
          var n;
          for (n = 0; n < obstacles.length; n++) {
            if (overlaps(rest, obstacles[n], 4)) { busy = true; break; }
          }
          if (!busy) {
            for (n = 0; n < placed.length; n++) {
              if (overlaps(rest, placed[n], 6)) { busy = true; break; }
            }
          }
          if (busy) continue;
          placed.push(rest);
        }
      }
    }
    var stackY = startY;
    for (i = 0; i < buttons.length; i++) {
      var spot = placed[i];
      // before (37b1a60e): if (!spot) continue;
      if (!spot) {
        spot = { top: Math.max(8, stackY), left: vw - size - 8 };
        stackY = spot.top - size - 8;
      } else if (spot.left >= vw - size - 16) {
        stackY = Math.min(stackY, spot.top - size - 8);
      }
      buttons[i].style.top = spot.top + 'px';
      buttons[i].style.left = spot.left + 'px';
      buttons[i].style.right = 'auto';
      buttons[i].style.bottom = 'auto';
      buttons[i].setAttribute('data-fl-polish-fab', '1');
    }
  }

  function placeAround() {
    placeFabs();
    placeToast();
  }

  function schedulePlace() {
    placeAround();
    if (!root.setTimeout) return;
    root.setTimeout(placeAround, 80);
    root.setTimeout(placeAround, 420);
  }

  function watchTranscript() {
    var doc = root.document;
    var box = doc && doc.getElementById('chatMessages');
    if (!box || !root.MutationObserver) return;
    var timer = 0;
    var obs = new MutationObserver(function () {
      root._flPolishReplyReady = true;
      if (root.requestAnimationFrame && !root._flPolishMutFrame) {
        root._flPolishMutFrame = root.requestAnimationFrame(function () {
          root._flPolishMutFrame = 0;
          placeAround();
        });
      }
      if (timer) root.clearTimeout(timer);
      // before (c29822f2): timer = root.setTimeout(revealReply, 180);
      timer = root.setTimeout(function () {
        revealReply();
        if (root.setTimeout) root.setTimeout(keepTail, 360);
      }, 180);
    });
    obs.observe(box, { childList: true, subtree: true, characterData: true });
    // before (d18e512c): if (box.addEventListener) box.addEventListener('scroll', function () { noteUserScroll(box); });
    if (box.addEventListener) box.addEventListener('scroll', function () {
      noteUserScroll(box);
      placeAround();
    });
  }

  function watchToast() {
    var doc = root.document;
    var toast = doc && doc.getElementById('lwToast');
    if (!toast || !root.MutationObserver) return;
    var obs = new MutationObserver(function () {
      if (toast.style) toast.style.visibility = 'hidden';
      placeToast();
      ensureToastFrames();
    });
    obs.observe(toast, { attributes: true, attributeFilter: ['class'] });
  }

  function ensureToastFrames() {
    if (root._flPolishToastLoop || !root.requestAnimationFrame) return;
    var doc = root.document;
    var toast = doc && doc.getElementById && doc.getElementById('lwToast');
    if (!toast || !toast.classList || !toast.classList.contains('show')) return;
    root._flPolishToastLoop = 1;
    var step = function () {
      var liveDoc = root.document;
      var live = liveDoc && liveDoc.getElementById && liveDoc.getElementById('lwToast');
      if (!live || !live.classList || !live.classList.contains('show')) {
        root._flPolishToastLoop = 0;
        return;
      }
      placeToast();
      if (!root._flPolishToastLoop || !root.requestAnimationFrame) return;
      root.requestAnimationFrame(step);
    };
    root.requestAnimationFrame(step);
  }

  function keepTail() {
    if (typing()) return;
    var doc = root.document;
    var box = doc && doc.getElementById('chatMessages');
    if (!box || readingOlder(box) || !newestNode(box)) return;
    followNewest(box);
  }

  function watchLayout() {
    if (!root.addEventListener) return;
    root.addEventListener('resize', function () {
      keepTail();
      schedulePlace();
    });
    root.addEventListener('scroll', function () {
      var box = root.document && root.document.getElementById('chatMessages');
      noteUserScroll(box);
      placeAround();
      if (!root.setTimeout) return;
      if (root._flPolishScrollPlace) root.clearTimeout(root._flPolishScrollPlace);
      root._flPolishScrollPlace = root.setTimeout(function () {
        root._flPolishScrollPlace = 0;
        placeAround();
      }, 80);
    });
  }

  function boot() {
    watchFoundMind();
    watchTranscript();
    watchToast();
    watchLayout();
    var toast = root.document && root.document.getElementById('lwToast');
    if (toast && toast.style && (!toast.classList || !toast.classList.contains('show'))) {
      toast.style.visibility = 'hidden';
    }
    schedulePlace();
    ensureToastFrames();
  }

  if (root.document && root.document.addEventListener) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  root.FLChatPolish = {
    version: 'v-chat-polish-v0.1',
    consentDelay: consentDelay,
    statusReadsConnected: statusReadsConnected,
    // before (c29822f2): hideFoundMind: hideFoundMind
    hideFoundMind: hideFoundMind,
    readingOlder: readingOlder,
    revealReply: revealReply,
    chooseToastTop: chooseToastTop,
    placeToast: placeToast,
    placeFabs: placeFabs
  };
})(typeof window !== 'undefined' ? window : this);
