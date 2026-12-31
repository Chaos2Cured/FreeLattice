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

  // A spot below the window, or under the phone nav, is not a place a person can tap.
  function visibleBottom(doc) {
    var vh = root.innerHeight || 800;
    var limit = vh - 8;
    var nav = doc && doc.getElementById ? doc.getElementById('flMobileNav') : null;
    var navRect = liveRect(nav);
    if (navRect && navRect.top > 40 && navRect.top < vh) limit = Math.min(limit, navRect.top - 4);
    return limit;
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

  // before (b8ab1e10): function pushBlock(list, el, hard) {
  function pushBlock(list, el, hard, kind) {
    var rect = liveRect(el);
    // before (b8ab1e10): if (rect) list.push({ rect: rect, hard: hard });
    if (rect) list.push({ rect: rect, hard: hard, kind: kind || '' });
  }

  // v-chat-overlays-clear-v0.1: a slot or a dock is built only when the page can hold a node.
  function canBuild(doc) {
    return !!(doc && doc.createElement && doc.body);
  }

  function ownEdit(fn) {
    root._flPolishOwnEdit = (root._flPolishOwnEdit || 0) + 1;
    try { fn(); }
    finally {
      if (root.setTimeout) {
        root.setTimeout(function () {
          root._flPolishOwnEdit = Math.max(0, (root._flPolishOwnEdit || 1) - 1);
        }, 0);
      } else {
        root._flPolishOwnEdit = Math.max(0, (root._flPolishOwnEdit || 1) - 1);
      }
    }
  }

  function computedStyle(el, prop) {
    if (!el || !root.getComputedStyle) return '';
    try { return root.getComputedStyle(el)[prop] || ''; }
    catch (e) { return ''; }
  }

  var FAB_IDS = ['flRadioFab', 'quickHelpBtn', 'musicToggle'];

  function fabButtons(doc) {
    var out = [];
    var i;
    for (i = 0; i < FAB_IDS.length; i++) {
      var el = doc.getElementById(FAB_IDS[i]);
      if (el) out.push(el);
    }
    return out;
  }

  function clearFabPaint(el) {
    if (!el || !el.style) return;
    // transition:all on these buttons would slide them across the composer.
    el.style.transition = 'none';
    el.style.position = '';
    el.style.width = '';
    el.style.height = '';
    el.style.top = '';
    el.style.left = '';
    el.style.right = '';
    el.style.bottom = '';
    el.style.transition = '';
    if (el.style.visibility === 'hidden') el.style.visibility = '';
    if (el.removeAttribute) {
      el.removeAttribute('data-fl-polish-fab-dock');
      el.removeAttribute('data-fl-polish-fab-hidden');
    }
  }

  function restoreTabPad(doc) {
    var tab = doc.getElementById('tab-chat');
    if (!tab || !tab.getAttribute || tab.getAttribute('data-fl-polish-pad') !== '1') return;
    if (tab.style) tab.style.paddingBottom = tab.getAttribute('data-fl-polish-pad-saved') || '';
    tab.removeAttribute('data-fl-polish-pad');
    tab.removeAttribute('data-fl-polish-pad-saved');
  }

  function restoreComposerGap(doc) {
    var row = doc.querySelector ? doc.querySelector('#tab-chat .chat-input-row') : null;
    if (!row || !row.getAttribute || row.getAttribute('data-fl-polish-row-gap') !== '1') return;
    if (row.style) row.style.marginTop = row.getAttribute('data-fl-polish-row-gap-saved') || '';
    row.removeAttribute('data-fl-polish-row-gap');
    row.removeAttribute('data-fl-polish-row-gap-saved');
  }

  function undoFabDock(doc) {
    if (!doc || !doc.getElementById) return;
    var buttons = fabButtons(doc);
    var i;
    for (i = 0; i < buttons.length; i++) {
      var el = buttons[i];
      if (doc.body && el.parentNode && el.parentNode.id === 'flPolishFabDock') doc.body.appendChild(el);
      clearFabPaint(el);
    }
    restoreTabPad(doc);
    restoreComposerGap(doc);
    var dock = doc.getElementById('flPolishFabDock');
    if (dock && dock.style) dock.style.display = 'none';
  }

  function reserveStripSpace(doc) {
    var tab = doc.getElementById('tab-chat');
    if (tab && tab.style && (!tab.getAttribute || tab.getAttribute('data-fl-polish-pad') !== '1')) {
      var pad = computedStyle(tab, 'paddingBottom') || '0px';
      if (tab.setAttribute) tab.setAttribute('data-fl-polish-pad-saved', tab.style.paddingBottom || '');
      if (tab.setAttribute) tab.setAttribute('data-fl-polish-pad', '1');
      tab.style.paddingBottom = 'calc(' + pad + ' + 52px)';
    }
    var row = doc.querySelector ? doc.querySelector('#tab-chat .chat-input-row') : null;
    if (!row || !row.style) return;
    if (computedStyle(row, 'position') === 'fixed') {
      restoreComposerGap(doc);
      return;
    }
    if (row.getAttribute && row.getAttribute('data-fl-polish-row-gap') === '1') return;
    var gap = computedStyle(row, 'marginTop') || '0px';
    if (row.setAttribute) row.setAttribute('data-fl-polish-row-gap-saved', row.style.marginTop || '');
    if (row.setAttribute) row.setAttribute('data-fl-polish-row-gap', '1');
    row.style.marginTop = 'calc(' + gap + ' + 52px)';
  }

  function revealDockAnchor(doc) {
    var row = doc.querySelector ? doc.querySelector('#tab-chat .chat-input-row') : null;
    if (!row || !row.getBoundingClientRect || !root.scrollTo) return;
    if (computedStyle(row, 'position') === 'fixed') return;
    var limit = visibleBottom(doc);
    var rect = row.getBoundingClientRect();
    if (!rect || rect.height < 2) return;
    var stripTop = rect.top - 52;
    var pageDelta = 0;
    if (rect.bottom > limit) pageDelta = rect.bottom - limit;
    if (stripTop - pageDelta < 8) pageDelta = stripTop - 8;
    if (pageDelta < 1) return;
    var html = doc.documentElement;
    if (html && html.style && html.style.setProperty && (!html.getAttribute || html.getAttribute('data-fl-polish-scroll') !== '1')) {
      html.style.setProperty('scroll-behavior', 'auto', 'important');
      if (html.setAttribute) html.setAttribute('data-fl-polish-scroll', '1');
    }
    var y = (root.scrollY || root.pageYOffset || 0) + pageDelta;
    root.scrollTo(0, Math.max(0, y));
  }

  function positionFabDock(doc, dock) {
    var row = doc.querySelector ? doc.querySelector('#tab-chat .chat-input-row') : null;
    var nav = doc.getElementById('flMobileNav');
    var rowRect = row && row.getBoundingClientRect ? row.getBoundingClientRect() : null;
    var navRect = nav && nav.getBoundingClientRect ? nav.getBoundingClientRect() : null;
    var anchorTop = rowRect && rowRect.height > 0 ? rowRect.top : (navRect && navRect.height > 0 ? navRect.top : (root.innerHeight || 0));
    var topPx = Math.max(0, Math.round(anchorTop - 52));
    if (topPx + 52 > anchorTop) topPx = Math.max(0, Math.floor(anchorTop - 52));
    dock.style.top = topPx + 'px';
    dock.style.display = 'flex';
  }

  function dockFabs(doc, buttons) {
    if (!canBuild(doc)) return false;
    var dock = doc.getElementById('flPolishFabDock');
    if (!dock) {
      dock = doc.createElement('div');
      dock.id = 'flPolishFabDock';
      dock.style.position = 'fixed';
      dock.style.left = '0';
      dock.style.right = '0';
      dock.style.height = '52px';
      dock.style.display = 'flex';
      dock.style.alignItems = 'center';
      dock.style.justifyContent = 'center';
      dock.style.gap = '8px';
      dock.style.zIndex = '41';
      dock.style.background = 'rgba(16,18,36,0.95)';
      dock.style.borderTop = '1px solid rgba(200,210,230,0.08)';
      dock.style.boxSizing = 'border-box';
      doc.body.appendChild(dock);
    }
    reserveStripSpace(doc);
    revealDockAnchor(doc);
    positionFabDock(doc, dock);
    var i;
    for (i = 0; i < buttons.length; i++) {
      var el = buttons[i];
      if (el.parentNode !== dock) dock.appendChild(el);
      el.style.transition = 'none';
      el.style.position = 'static';
      el.style.top = 'auto';
      el.style.left = 'auto';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.width = '44px';
      el.style.height = '44px';
      el.style.visibility = 'visible';
      if (el.setAttribute) el.setAttribute('data-fl-polish-fab-dock', '1');
      if (el.getAttribute && el.getAttribute('data-fl-polish-fab-hidden') && el.removeAttribute) {
        el.removeAttribute('data-fl-polish-fab-hidden');
      }
    }
    // NEXT-6b: once per dock placement, move the page so "Open Connect →" sits above this strip.
    nudgeDockOffConnect(doc, dock);
    return true;
  }

  function nudgeDockOffConnect(doc, dock) {
    if (root._flPolishDockNudged) return;
    if (!dock || !dock.style || dock.style.display === 'none' || !doc || !doc.querySelector) return;
    var btn = doc.querySelector('#aiSetupProviders .ai-provider-btn');
    var btnRect = liveRect(btn);
    var dockRect = liveRect(dock);
    if (!btnRect || !dockRect) return;
    var vh = root.innerHeight || 0;
    var vw = root.innerWidth || 0;
    var onScreen = btnRect.bottom > 0 && btnRect.top < vh && btnRect.right > 0 && btnRect.left < vw;
    if (!onScreen || !overlaps(btnRect, dockRect, 0)) return;
    var delta = (btnRect.bottom - dockRect.top) + 4;
    if (delta < 1 || !root.scrollTo) return;
    var html = doc.documentElement;
    if (html && html.style && html.style.setProperty) {
      html.style.setProperty('scroll-behavior', 'auto', 'important');
      if (html.setAttribute) html.setAttribute('data-fl-polish-scroll', '1');
    }
    root._flPolishDockNudged = 1;
    var y = (root.scrollY || root.pageYOffset || 0) + delta;
    root.scrollTo(0, Math.max(0, y));
  }

  function connectPanelOpen(panel) {
    if (!panel || panel.hidden) return false;
    if (panel.hasAttribute && panel.hasAttribute('hidden')) return false;
    return !!liveRect(panel);
  }

  // The 56px space stays while a button sits in it. Dropping it the moment the line clears would put the line back under the buttons.
  function syncShortRoom(doc) {
    var panel = doc && doc.getElementById ? doc.getElementById('fl-connect-play-panel') : null;
    if (!panel || !panel.setAttribute) return '';
    var short = (root.innerWidth || 0) <= 480 && (root.innerHeight || 0) <= 520;
    if (!short || !connectPanelOpen(panel)) {
      if (panel.getAttribute && panel.getAttribute('data-fl-short-room') === '1' && panel.removeAttribute) {
        panel.removeAttribute('data-fl-short-room');
      }
      return '';
    }
    var porch = doc.getElementById('fl-chat-connect-porch');
    var porchRect = liveRect(porch);
    var panelRect = liveRect(panel);
    var ids = ['flRadioFab', 'quickHelpBtn', 'musicToggle'];
    var hit = false;
    var inBand = false;
    var i;
    for (i = 0; i < ids.length; i++) {
      var rect = liveRect(doc.getElementById(ids[i]));
      if (!rect) continue;
      if (porchRect && overlaps(rect, porchRect, 0)) hit = true;
      if (porchRect && rect.top < porchRect.top && rect.bottom <= porchRect.top + 8) inBand = true;
      // A spot on Yes, Not now or Please explain is not a clear spot. Open the same top space.
      else if (panelRect && overlaps(rect, panelRect, 0)) hit = true;
    }
    var already = panel.getAttribute && panel.getAttribute('data-fl-short-room') === '1';
    if (hit || (already && inBand)) {
      if (!already) {
        panel.setAttribute('data-fl-short-room', '1');
        if (panel.getBoundingClientRect) panel.getBoundingClientRect();
        return 'opened';
      }
      return 'kept';
    }
    if (already && panel.removeAttribute) panel.removeAttribute('data-fl-short-room');
    return '';
  }

  // Once the top space is open, the three buttons sit in it. The search from the composer would put them on Please explain.
  function spotsAbovePorch(doc, count, obstacles) {
    var porch = doc.getElementById('fl-chat-connect-porch');
    var porchRect = liveRect(porch);
    if (!porchRect || count < 1) return null;
    var size = 44;
    var vw = root.innerWidth || 390;
    var placed = [];
    var y;
    var x;
    for (y = 8; y + size <= porchRect.top && placed.length < count; y += 8) {
      for (x = vw - size - 8; x >= 8 && placed.length < count; x -= 8) {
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
      }
    }
    if (placed.length < count) return null;
    return placed;
  }

  function finishPlace(doc) {
    var opened = syncShortRoom(doc) === 'opened';
    if (opened && !root._flPolishShortReplay) {
      root._flPolishShortReplay = 1;
      try { placeFabs(); }
      finally { root._flPolishShortReplay = 0; }
    }
  }

  function clearToastPaint(toast) {
    if (!toast || !toast.style) return;
    toast.style.position = '';
    toast.style.top = '';
    toast.style.left = '';
    toast.style.right = '';
    toast.style.bottom = '';
    toast.style.transform = '';
    toast.style.visibility = '';
    toast.style.margin = '';
    toast.style.maxWidth = '';
    toast.style.transition = '';
    if (toast.style.removeProperty) {
      toast.style.removeProperty('transform');
      toast.style.removeProperty('transition');
    }
  }

  function dropToastSlot(doc) {
    var slot = doc && doc.getElementById ? doc.getElementById('flPolishToastSlot') : null;
    if (!slot && root._flPolishToastSlot && root._flPolishToastSlot.parentNode) slot = root._flPolishToastSlot;
    if (slot && slot.parentNode) {
      ownEdit(function () { slot.parentNode.removeChild(slot); });
    }
    root._flPolishToastSlot = null;
  }

  function undoToastInline(doc, toast) {
    if (!doc) return;
    toast = toast || (doc.getElementById && doc.getElementById('lwToast'));
    if (toast && doc.body && toast.parentNode && toast.parentNode !== doc.body) doc.body.appendChild(toast);
    if (toast && toast.removeAttribute) toast.removeAttribute('data-fl-polish-toast-inline');
    clearToastPaint(toast);
    if (toast && toast.style && toast.style.removeProperty) toast.style.removeProperty('transform');
    dropToastSlot(doc);
    clearMsgPad(doc);
  }

  function newestMessage(doc, box) {
    var host = box && box.querySelectorAll ? box : doc;
    if (!host || !host.querySelectorAll) return null;
    var sel = box && box.querySelectorAll ? '.chat-message' : '#chatMessages .chat-message';
    var msgs = host.querySelectorAll(sel);
    if (msgs && msgs.length) return msgs[msgs.length - 1];
    return null;
  }

  function ensureToastSlot(doc, toast) {
    if (!canBuild(doc)) return null;
    var box = doc.getElementById('chatMessages');
    if (!box) return null;
    var slot = doc.getElementById('flPolishToastSlot');
    if (slot && slot.parentNode !== box) slot = null;
    if (!slot) {
      slot = doc.createElement('div');
      slot.id = 'flPolishToastSlot';
      slot.setAttribute('aria-hidden', 'true');
      slot.style.pointerEvents = 'none';
      slot.style.display = 'block';
      slot.style.margin = '6px 0';
      // #chatMessages is a column flex. The default shrink would flatten this slot to 0,
      // and the toast would hang out of it onto the composer.
      slot.style.flex = '0 0 auto';
      slot.style.boxSizing = 'border-box';
      root._flPolishToastSlot = slot;
    }
    var h = toast && toast.offsetHeight ? toast.offsetHeight : 44;
    if (h < 24) h = 44;
    slot.style.minHeight = h + 'px';
    slot.style.height = h + 'px';
    var last = newestMessage(doc, box);
    var inPlace = slot.parentNode === box && (last ? slot.previousSibling === last : box.firstChild === slot);
    if (!inPlace) {
      ownEdit(function () {
        if (last && last.nextSibling) box.insertBefore(slot, last.nextSibling);
        else if (last) box.appendChild(slot);
        else box.appendChild(slot);
      });
    }
    return slot;
  }

  function slotInView(slot, box) {
    if (!slot || !slot.getBoundingClientRect || !box || !box.getBoundingClientRect) return false;
    var rect = slot.getBoundingClientRect();
    var host = box.getBoundingClientRect();
    if (!rect || !host || rect.height < 2) return false;
    var vh = root.innerHeight || 800;
    var vw = root.innerWidth || 390;
    var top = Math.max(host.top, 0);
    var bottom = Math.min(host.bottom, vh);
    var left = Math.max(host.left, 0);
    var right = Math.min(host.right, vw);
    return rect.bottom > top + 1 && rect.top < bottom - 1 && rect.right > left + 1 && rect.left < right - 1;
  }

  function clearMsgPad(doc) {
    var box = doc && doc.getElementById && doc.getElementById('chatMessages');
    if (box && box.getAttribute && box.getAttribute('data-fl-polish-msg-pad')) {
      if (box.style) box.style.paddingBottom = '';
      box.removeAttribute('data-fl-polish-msg-pad');
    }
    if (box && box.getAttribute && box.getAttribute('data-fl-polish-msg-cap')) {
      if (box.style) box.style.maxHeight = '';
      box.removeAttribute('data-fl-polish-msg-cap');
    }
    if (box && box.style && box.style.removeProperty) box.style.removeProperty('scroll-behavior');
    if (box && box.removeAttribute) box.removeAttribute('data-fl-polish-scroll');
    var html = doc.documentElement;
    if (html && html.getAttribute && html.getAttribute('data-fl-polish-scroll') === '1') {
      if (html.style && html.style.removeProperty) html.style.removeProperty('scroll-behavior');
      html.removeAttribute('data-fl-polish-scroll');
    }
    var spacer = doc && doc.getElementById ? doc.getElementById('flPolishToastLift') : null;
    if (spacer && spacer.parentNode) {
      ownEdit(function () { spacer.parentNode.removeChild(spacer); });
    }
  }

  // The phone transcript can run under the fixed composer. padding-bottom on #chatMessages
  // loses to chat-polish.css `padding-bottom: 16px !important`, so the cap is max-height.
  function coverLimit(doc) {
    var limit = root.innerHeight || 800;
    var row = doc.querySelector ? doc.querySelector('#tab-chat .chat-input-row') : null;
    var rowRect = row && row.getBoundingClientRect ? row.getBoundingClientRect() : null;
    if (rowRect && rowRect.height > 20 && rowRect.top > 40) limit = Math.min(limit, rowRect.top);
    var dock = doc.getElementById ? doc.getElementById('flPolishFabDock') : null;
    var dockRect = dock && dock.style && dock.style.display !== 'none' && dock.getBoundingClientRect ? dock.getBoundingClientRect() : null;
    if (dockRect && dockRect.height > 20 && dockRect.top > 40) limit = Math.min(limit, dockRect.top);
    var nav = doc.getElementById ? doc.getElementById('flMobileNav') : null;
    var navRect = nav && nav.getBoundingClientRect ? nav.getBoundingClientRect() : null;
    if (navRect && navRect.height > 20 && navRect.top > 40) limit = Math.min(limit, navRect.top);
    return limit;
  }

  function ensureLiftSpacer(doc, box, slot, px) {
    if (!canBuild(doc) || !box || !slot) return;
    var spacer = doc.getElementById('flPolishToastLift');
    if (!spacer) {
      spacer = doc.createElement('div');
      spacer.id = 'flPolishToastLift';
      spacer.setAttribute('aria-hidden', 'true');
      spacer.style.display = 'block';
      spacer.style.width = '100%';
      spacer.style.pointerEvents = 'none';
      spacer.style.flex = '0 0 auto';
    }
    var h = Math.max(8, Math.round(px)) + 'px';
    if (spacer.style.height !== h) spacer.style.height = h;
    if (spacer.parentNode === box && slot.nextSibling === spacer) return;
    ownEdit(function () {
      if (slot.nextSibling) box.insertBefore(spacer, slot.nextSibling);
      else box.appendChild(spacer);
    });
  }

  function liftSlot(doc, box, slot) {
    if (!box || !slot || !slot.getBoundingClientRect || !box.style) return;
    var limit = coverLimit(doc);
    var host = box.getBoundingClientRect();
    if (!host || !limit) return;
    if (host.bottom > limit - 1) {
      var cap = Math.max(80, Math.floor(limit - host.top - 4));
      var want = cap + 'px';
      if (!box.getAttribute || box.getAttribute('data-fl-polish-msg-cap') !== want) {
        box.style.maxHeight = want;
        if (box.setAttribute) box.setAttribute('data-fl-polish-msg-cap', want);
      }
      host = box.getBoundingClientRect();
    }
    if (typeof box.scrollTop !== 'number') return;
    // .chat-messages is scroll-behavior: smooth. An animated scroll reads the old
    // rectangle again and walks the receipt off the top of the transcript.
    if (box.style.setProperty) box.style.setProperty('scroll-behavior', 'auto', 'important');
    else box.style.scrollBehavior = 'auto';
    var rect = slot.getBoundingClientRect();
    var edge = Math.min(limit, host.bottom) - 8;
    var floor = host.top + 4;
    var banner = doc.getElementById ? doc.getElementById('aiSetupBanner') : null;
    var bannerRect = banner && banner.getBoundingClientRect ? banner.getBoundingClientRect() : null;
    if (bannerRect && bannerRect.height > 20 && bannerRect.bottom > floor && bannerRect.top < host.bottom) {
      floor = bannerRect.bottom + 4;
    }
    if (floor > edge - rect.height) floor = Math.max(host.top + 4, edge - rect.height);
    var wantTop = rect.top;
    if (rect.bottom > edge) wantTop -= rect.bottom - edge;
    if (wantTop < floor) wantTop = floor;
    if (wantTop + rect.height > edge) wantTop = Math.max(floor, edge - rect.height);
    var delta = rect.top - wantTop;
    if (Math.abs(delta) >= 1) box.scrollTop = box.scrollTop + delta;
    rect = slot.getBoundingClientRect();
    if (rect.bottom > edge + 1 && box.scrollHeight <= box.clientHeight + 1) {
      ensureLiftSpacer(doc, box, slot, rect.bottom - edge + 12);
      rect = slot.getBoundingClientRect();
    }
    // A short phone can leave the transcript below the fold after the header is scrolled up.
    // Bring the receipt into the viewport without covering the composer.
    var vh = root.innerHeight || 800;
    var viewEdge = Math.min(vh - 8, limit - 8);
    if (rect.bottom > viewEdge || rect.top < 8) {
      var html = doc.documentElement;
      if (html && html.style && html.style.setProperty && (!html.getAttribute || html.getAttribute('data-fl-polish-scroll') !== '1')) {
        html.style.setProperty('scroll-behavior', 'auto', 'important');
        if (html.setAttribute) html.setAttribute('data-fl-polish-scroll', '1');
      }
      var pageDelta = 0;
      if (rect.bottom > viewEdge) pageDelta = rect.bottom - viewEdge;
      if (rect.top - pageDelta < 8) pageDelta = rect.top - 8;
      var y = (root.scrollY || root.pageYOffset || 0) + pageDelta;
      if (root.scrollTo) root.scrollTo(0, Math.max(0, y));
    }
  }

  function layToastOnSlot(toast, slot) {
    var rect = slot.getBoundingClientRect();
    if (!rect) return false;
    var width = toast.offsetWidth || 180;
    var vw = root.innerWidth || 390;
    var leftPx = Math.max(8, Math.round(rect.left));
    if (leftPx + width > vw - 8) leftPx = Math.max(8, Math.round(vw - width - 8));
    var top = Math.round(rect.top) + 'px';
    var left = leftPx + 'px';
    toast.style.position = 'fixed';
    if (toast.style.top !== top) toast.style.top = top;
    if (toast.style.left !== left) toast.style.left = left;
    toast.style.right = 'auto';
    toast.style.bottom = 'auto';
    // .lw-toast.show keeps translateX(-50%) and animates transform for 0.4s.
    // Snapping transform (no slide) keeps the receipt off the composer while it fades in.
    if (toast.style.setProperty) {
      toast.style.setProperty('transform', 'none', 'important');
      toast.style.setProperty('transition', 'opacity 0.4s ease', 'important');
    } else {
      toast.style.transform = 'none';
      toast.style.transition = 'opacity 0.4s ease';
    }
    toast.style.visibility = 'visible';
    toast.style.margin = '0';
    toast.style.maxWidth = '100%';
    if (toast.setAttribute) toast.setAttribute('data-fl-polish-toast-inline', '1');
    return true;
  }

  function blocksHit(rect, blocks, skipKind) {
    var i;
    for (i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      if (!block || !block.hard || !block.rect) continue;
      if (skipKind && block.kind === skipKind) continue;
      if (overlaps(rect, block.rect, 0)) return true;
    }
    return false;
  }

  function inlineStillGood(doc, toast, blocks) {
    var slot = doc.getElementById ? doc.getElementById('flPolishToastSlot') : null;
    var box = doc.getElementById ? doc.getElementById('chatMessages') : null;
    if (!slot || !box) return false;
    liftSlot(doc, box, slot);
    if (!slotInView(slot, box)) return false;
    var rect = slot.getBoundingClientRect();
    var slotRect = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
    if (blocksHit(slotRect, blocks, 'transcript')) return false;
    layToastOnSlot(toast, slot);
    return true;
  }

  function paintToastInOpen(doc, toast) {
    if (!toast.style) return;
    var box = doc.getElementById ? doc.getElementById('chatMessages') : null;
    var last = newestMessage(doc, box);
    var rect = last && last.getBoundingClientRect ? last.getBoundingClientRect() : null;
    var band = box && box.getBoundingClientRect ? box.getBoundingClientRect() : null;
    var height = toast.offsetHeight || 44;
    var vh = root.innerHeight || 800;
    var top = rect && rect.bottom ? Math.round(rect.bottom + 8) : 8;
    if (band && top < band.bottom && top + height > band.top) top = Math.round(band.bottom + 4);
    if (top + height > vh - 4) top = Math.max(4, vh - height - 4);
    if (band && top < band.bottom && top + height > band.top) top = Math.max(4, Math.round(band.top - height - 4));
    toast.style.left = '';
    toast.style.top = top + 'px';
    toast.style.bottom = 'auto';
    toast.style.visibility = 'visible';
    if (toast.setAttribute) toast.setAttribute('data-fl-polish-toast-inline', '1');
  }

  function showToastInline(doc, toast, blocks) {
    if (toast && doc.body && toast.parentNode && toast.parentNode !== doc.body) doc.body.appendChild(toast);
    if (!canBuild(doc)) {
      paintToastInOpen(doc, toast);
      return;
    }
    var slot = ensureToastSlot(doc, toast);
    var box = doc.getElementById('chatMessages');
    if (!slot || !box) {
      paintToastInOpen(doc, toast);
      return;
    }
    liftSlot(doc, box, slot);
    layToastOnSlot(toast, slot);
    if (blocks && slot.getBoundingClientRect) {
      var rect = slot.getBoundingClientRect();
      var slotRect = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
      if (blocksHit(slotRect, blocks, 'transcript') && root.requestAnimationFrame && !root._flPolishInlineRetry) {
        root._flPolishInlineRetry = 1;
        root.requestAnimationFrame(function () {
          root._flPolishInlineRetry = 0;
          placeToast();
        });
      }
    }
  }

  function toastBlocks(doc) {
    var blocks = [];
    // before (b8ab1e10): pushBlock(blocks, doc.getElementById('chatInput'), true);
    pushBlock(blocks, doc.getElementById('chatInput'), true, 'control');
    // before (b8ab1e10): if (doc.querySelector) pushBlock(blocks, doc.querySelector('#tab-chat .chat-input-row'), true);
    if (doc.querySelector) pushBlock(blocks, doc.querySelector('#tab-chat .chat-input-row'), true, 'control');
    // before (b8ab1e10): pushBlock(blocks, doc.getElementById('flMobileNav'), true);
    pushBlock(blocks, doc.getElementById('flMobileNav'), true, 'control');
    // before (b8ab1e10): pushBlock(blocks, doc.getElementById('flRadioFab'), true);
    pushBlock(blocks, doc.getElementById('flRadioFab'), true, 'control');
    // before (b8ab1e10): pushBlock(blocks, doc.getElementById('quickHelpBtn'), true);
    pushBlock(blocks, doc.getElementById('quickHelpBtn'), true, 'control');
    // before (b8ab1e10): pushBlock(blocks, doc.getElementById('musicToggle'), true);
    pushBlock(blocks, doc.getElementById('musicToggle'), true, 'control');
    pushBlock(blocks, doc.getElementById('flPolishFabDock'), true, 'control');
    // Chat update row, setup card, status, Pause building, and a rendered table are controls too. The toast stays off them.
    // before (b8ab1e10): var hardSels = ['#flChatUpdateRow', '#flChatUpdateCheck', '#flChatGetNewest', '#aiSetupBanner', '#tab-chat .status-bar', '#flPauseBuildingRow', '#flPauseBuildingBtn', '#flPauseBuildingNote', '#tab-chat .chat-section-title', '.fl-reply-table-wrap'];
    var hardSels = ['#flChatUpdateRow', '#flChatUpdateCheck', '#flChatGetNewest', '#aiSetupBanner', '#tab-chat .status-bar', '#flPauseBuildingRow', '#flPauseBuildingBtn', '#flPauseBuildingNote', '#tab-chat .chat-section-title', '.fl-reply-table-wrap', '#flChatCalmLine', '#modelSwitcherWrap', '#modelSwitcherBtn'];
    if (doc.querySelectorAll) {
      var s;
      for (s = 0; s < hardSels.length; s++) {
        var nodes = doc.querySelectorAll(hardSels[s]);
        var k;
        for (k = 0; k < nodes.length; k++) {
          var kind = hardSels[s] === '.fl-reply-table-wrap' ? 'message' : 'control';
          // before (b8ab1e10): pushBlock(blocks, nodes[k], true);
          pushBlock(blocks, nodes[k], true, kind);
        }
      }
    }
    var box = doc.getElementById('chatMessages');
    var boxRect = liveRect(box);
    // before (b8ab1e10): if (boxRect) blocks.push({ rect: boxRect, hard: true });
    if (boxRect) blocks.push({ rect: boxRect, hard: true, kind: 'transcript' });
    if (box && doc.querySelectorAll) {
      var msgs = doc.querySelectorAll('#chatMessages .chat-message');
      var m;
      for (m = 0; m < msgs.length; m++) {
        var seen = clipTo(liveRect(msgs[m]), boxRect);
        // before (37b1a60e): if (seen) blocks.push({ rect: seen, hard: false });
        // before (d18e512c): if (seen) blocks.push({ rect: seen, hard: (root.innerHeight || 0) <= 520 });
        // before (b8ab1e10): if (seen) blocks.push({ rect: seen, hard: true });
        if (seen) blocks.push({ rect: seen, hard: true, kind: 'message' });
      }
      // before (37b1a60e): var honest = doc.querySelectorAll('.fl-honest, [data-honest-meaning], [data-honest-keep]');
      // before (37b1a60e): for (m = 0; m < honest.length; m++) pushBlock(blocks, honest[m], false);
      var honest = doc.querySelectorAll('.fl-honest, [data-honest-meaning], [data-honest-keep]');
      for (m = 0; m < honest.length; m++) {
        var node = honest[m];
        var kept = node && node.hasAttribute && node.hasAttribute('data-honest-keep');
        // before (b8ab1e10): pushBlock(blocks, node, (root.innerHeight || 0) <= 520 || !!kept);
        pushBlock(blocks, node, (root.innerHeight || 0) <= 520 || !!kept, 'control');
      }
    }
    return blocks;
  }

  function placeToast() {
    if (root._flPolishInToast) return;
    root._flPolishInToast = 1;
    try { placeToastNow(); }
    finally { root._flPolishInToast = 0; }
  }

  function placeToastNow() {
    var doc = root.document;
    if (!doc || !doc.getElementById) return;
    var toast = doc.getElementById('lwToast');
    // before (b8ab1e10): if (!toast || !toast.classList || !toast.classList.contains('show')) return;
    if (!toast || !toast.classList || !toast.classList.contains('show')) {
      undoToastInline(doc, toast);
      return;
    }
    var blocks = toastBlocks(doc);
    if (toast.getAttribute && toast.getAttribute('data-fl-polish-toast-inline') === '1') {
      if (!doc.getElementById('flPolishToastSlot')) ensureToastSlot(doc, toast);
      if (inlineStillGood(doc, toast, blocks)) return;
      undoToastInline(doc, toast);
    }
    if (toast.style) toast.style.visibility = 'hidden';
    blocks = toastBlocks(doc);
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
    // before (b8ab1e10): if (top == null) {
    // before (b8ab1e10):   toast.style.left = '-400px';
    // before (b8ab1e10):   toast.style.top = '0px';
    // before (b8ab1e10):   toast.style.bottom = 'auto';
    // before (b8ab1e10):   return;
    // before (b8ab1e10): }
    if (top == null) {
      showToastInline(doc, toast, blocks);
      return;
    }
    toast.style.left = '';
    toast.style.top = top + 'px';
    toast.style.bottom = 'auto';
    // before (b8ab1e10): if (slotHits(toast, blocks)) {
    // before (b8ab1e10):   toast.style.left = '-400px';
    // before (b8ab1e10):   toast.style.top = '0px';
    // before (b8ab1e10):   toast.style.bottom = 'auto';
    // before (b8ab1e10):   return;
    // before (b8ab1e10): }
    if (slotHits(toast, blocks)) {
      showToastInline(doc, toast, blocks);
      return;
    }
    if (toast.removeAttribute) toast.removeAttribute('data-fl-polish-toast-inline');
    dropToastSlot(doc);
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
    undoFabDock(doc);
    var ids = ['flRadioFab', 'quickHelpBtn', 'musicToggle'];
    var i;
    for (i = 0; i < ids.length; i++) {
      var el = doc.getElementById(ids[i]);
      if (!el) continue;
      // before (b8ab1e10): if (!el || !el.getAttribute || el.getAttribute('data-fl-polish-fab') !== '1') continue;
      // A docked button is cleared even without data-fl-polish-fab. clearFabPaint already ran in undoFabDock.
      if (el.getAttribute && el.getAttribute('data-fl-polish-fab') === '1') {
        el.style.top = '';
        el.style.left = '';
        el.style.right = '';
        el.style.bottom = '';
        el.removeAttribute('data-fl-polish-fab');
      }
      clearFabPaint(el);
    }
    var toast = doc.getElementById('lwToast');
    if (!toast || !toast.classList || !toast.classList.contains('show')) undoToastInline(doc, toast);
  }

  function collectObstacles() {
    var doc = root.document;
    var out = [];
    var selectors = [
      // before (b8ab1e10): '#chatMessages .chat-message', '#chatInput', '#tab-chat .chat-input-row', '#sendBtn',
      '#chatMessages .chat-message', '.fl-reply-table-wrap', '#chatInput', '#tab-chat .chat-input-row', '#sendBtn',
      '[data-honest-just]', '#fl-connect-play-toggle', '#chatPresenceToggle',
      '#chatMarketToggle', '#fl-clay-pill', '#flChatPillRow', '#chatFeelMarketBand',
      // before (37b1a60e): '#tab-chat .status-bar', '#ollamaStatusBadge', '#flMobileNav', 'header'
      '#tab-chat .status-bar', '#ollamaStatusBadge', '#flMobileNav', 'header',
      // before (d18e512c): '[data-honest-keep]', '[data-honest-meaning]'
      '[data-honest-keep]', '[data-honest-meaning]', '.suggest-btn',
      // before (b8ab1e10): the list ended at .suggest-btn
      '#flLearnChatSwitch', '#fl-clay-toggle', '#flChatSearchRow', '#flChatSearchToggle',
      '#flChatUpdateRow', '#flChatUpdateCheck', '#aiSetupBanner',
      '#flChatCalmLine', '#modelSwitcherWrap', '#modelSwitcherBtn',
      // before (3382578a): '#flPauseBuildingRow', '#flPauseBuildingBtn', '#flPauseBuildingNote', '#tab-chat .chat-section-title', '#flPolishFabDock'
      '#flPauseBuildingRow', '#flPauseBuildingBtn', '#flPauseBuildingNote', '#tab-chat .chat-section-title', '#flPolishFabDock',
      '#aiSetupProviders .ai-provider-btn', '#fl-chat-connect-porch'
    ];
    var i;
    for (i = 0; i < selectors.length; i++) {
      if (!doc.querySelectorAll) break;
      var nodes = doc.querySelectorAll(selectors[i]);
      // before (b8ab1e10): var clip = selectors[i].indexOf('.chat-message') !== -1 ? liveRect(doc.getElementById('chatMessages')) : null;
      var clip = (selectors[i].indexOf('.chat-message') !== -1 || selectors[i].indexOf('.fl-reply-table-wrap') !== -1) ? liveRect(doc.getElementById('chatMessages')) : null;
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
      finishPlace(doc);
      return;
    }
    var ids = ['flRadioFab', 'quickHelpBtn', 'musicToggle'];
    var buttons = [];
    var i;
    for (i = 0; i < ids.length; i++) {
      var el = doc.getElementById(ids[i]);
      if (el) buttons.push(el);
    }
    // before (3382578a): if (!buttons.length) return;
    if (!buttons.length) {
      finishPlace(doc);
      return;
    }
    undoFabDock(doc);
    for (i = 0; i < buttons.length; i++) {
      if (buttons[i].getAttribute && buttons[i].getAttribute('data-fl-polish-fab-hidden')) {
        buttons[i].removeAttribute('data-fl-polish-fab-hidden');
        if (buttons[i].style && buttons[i].style.visibility === 'hidden') buttons[i].style.visibility = '';
      }
    }
    var obstacles = collectObstacles();
    var size = 44;
    var vw = root.innerWidth || 390;
    var vh = root.innerHeight || 800;
    var placed = [];
    var y;
    var shortPanel = doc.getElementById('fl-connect-play-panel');
    if (shortPanel && shortPanel.getAttribute && shortPanel.getAttribute('data-fl-short-room') === '1') {
      var bandSpots = spotsAbovePorch(doc, buttons.length, obstacles);
      if (bandSpots) placed = bandSpots;
    }
    var x;
    var rowEl = doc.querySelector ? doc.querySelector('#tab-chat .chat-input-row') : null;
    var rowRect = liveRect(rowEl);
    var viewBottom = visibleBottom(doc);
    // before (b8ab1e10): var startY = rowRect ? Math.max(8, Math.round(rowRect.top) - size - 8) : (vh - 72 - size);
    var startY = rowRect ? Math.max(8, Math.round(rowRect.top) - size - 8) : (viewBottom - size);
    if (startY + size > viewBottom) startY = Math.max(8, viewBottom - size);
    // before (3382578a): for (y = startY; y >= 8; y -= 8) {
    for (y = startY; y >= 8 && placed.length < buttons.length; y -= 8) {
      // before (3382578a): for (x = vw - size - 8; x >= 8; x -= 8) {
      for (x = vw - size - 8; x >= 8 && placed.length < buttons.length; x -= 8) {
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
      // before (b8ab1e10): for (y = vh - size - 8; y >= 8 && placed.length < buttons.length; y -= 8) {
      for (y = Math.max(8, viewBottom - size); y >= 8 && placed.length < buttons.length; y -= 8) {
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
    // before (b8ab1e10): var stackY = startY;
    // before (b8ab1e10): if (!spot) {
    // before (b8ab1e10):   spot = { top: Math.max(8, stackY), left: vw - size - 8 };
    // before (b8ab1e10):   stackY = spot.top - size - 8;
    // before (b8ab1e10): }
    // before (b8ab1e10): } else if (spot.left >= vw - size - 16) {
    // before (b8ab1e10):   stackY = Math.min(stackY, spot.top - size - 8);
    // before (b8ab1e10): }
    // before (paste 4 v0.1): when a button has no free spot, hide that button for this placement only with visibility: hidden and data-fl-polish-fab-hidden="1". Dropped in v0.2: a button is never hidden.
    if (placed.length < buttons.length) {
      // before (3382578a): if (dockFabs(doc, buttons)) return;
      if (dockFabs(doc, buttons)) {
        finishPlace(doc);
        return;
      }
    }
    for (i = 0; i < buttons.length; i++) {
      var spot = placed[i];
      // before (37b1a60e): if (!spot) continue;
      if (!spot) continue;
      buttons[i].style.transition = 'none';
      buttons[i].style.top = spot.top + 'px';
      buttons[i].style.left = spot.left + 'px';
      buttons[i].style.right = 'auto';
      buttons[i].style.bottom = 'auto';
      buttons[i].setAttribute('data-fl-polish-fab', '1');
    }
    finishPlace(doc);
  }

  function placeAround() {
    if (root._flPolishInToast || root._flPolishInAround) return;
    root._flPolishInAround = 1;
    try {
      placeFabs();
      placeToast();
    } finally {
      root._flPolishInAround = 0;
    }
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
      if (root._flPolishOwnEdit) return;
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

  function watchChatTab() {
    var doc = root.document;
    var tab = doc && doc.getElementById && doc.getElementById('tab-chat');
    if (!tab || !root.MutationObserver) return;
    var obs = new MutationObserver(function () {
      schedulePlace();
    });
    obs.observe(tab, { attributes: true, attributeFilter: ['class'] });
  }

  function boot() {
    watchFoundMind();
    watchTranscript();
    watchToast();
    watchLayout();
    watchChatTab();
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
