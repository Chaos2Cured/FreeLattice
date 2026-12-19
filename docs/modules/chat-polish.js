// Chat polish v0.1. Display helpers for the banner and the transcript.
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
    if (!statusReadsConnected()) return;
    var banner = root.document && root.document.getElementById('ollamaSuggestBanner');
    if (!banner || !banner.classList) return;
    if (banner.classList.contains('show')) banner.classList.remove('show');
  }

  function watchFoundMind() {
    var doc = root.document;
    if (!doc) return;
    hideFoundMind();
    var badge = doc.getElementById('ollamaStatusBadge');
    var status = doc.getElementById('statusText');
    if (root.MutationObserver) {
      var obs = new MutationObserver(hideFoundMind);
      if (badge) obs.observe(badge, { childList: true, characterData: true, subtree: true });
      if (status) obs.observe(status, { childList: true, characterData: true, subtree: true });
    }
  }

  function typing() {
    var doc = root.document;
    var input = doc && doc.getElementById('chatInput');
    return !!(input && doc.activeElement === input);
  }

  function readingOlder(box) {
    if (!box) return false;
    return box.scrollHeight - box.scrollTop - box.clientHeight > 120;
  }

  function boxInView(box) {
    if (!box || !box.getBoundingClientRect) return true;
    var rect = box.getBoundingClientRect();
    var height = root.innerHeight || 0;
    return rect.top >= 0 && rect.bottom <= height && rect.bottom > 0;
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
    if (boxInView(box)) return;
    var nodes = box.querySelectorAll ? box.querySelectorAll('.chat-message.assistant') : [];
    var last = nodes && nodes.length ? nodes[nodes.length - 1] : null;
    if (!last && box.lastElementChild) last = box.lastElementChild;
    if (last && last.scrollIntoView) {
      try { last.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      catch (e) { last.scrollIntoView(false); }
    }
  }

  function watchTranscript() {
    var doc = root.document;
    var box = doc && doc.getElementById('chatMessages');
    if (!box || !root.MutationObserver) return;
    var timer = 0;
    var obs = new MutationObserver(function () {
      root._flPolishReplyReady = true;
      if (timer) root.clearTimeout(timer);
      timer = root.setTimeout(revealReply, 180);
    });
    obs.observe(box, { childList: true, subtree: true, characterData: true });
  }

  function boot() {
    watchFoundMind();
    watchTranscript();
  }

  if (root.document && root.document.addEventListener) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  root.FLChatPolish = {
    version: 'v-chat-polish-v0.1',
    consentDelay: consentDelay,
    statusReadsConnected: statusReadsConnected,
    hideFoundMind: hideFoundMind
  };
})(typeof window !== 'undefined' ? window : this);
