// v-chat-reply-heal-v0.1
// A reply keeps the words the mind sent.
// Stream lines, including a last line with no newline, share one reader.
// Markdown is drawn with elements. Model text never becomes HTML.
// A thought block folds shut. A length limit gets one quiet note.
(function (root) {
  'use strict';

  var LENGTH_NOTE = 'This reply reached its length limit and may be cut short.';

  function readLine(line, providerType) {
    var trimmed = String(line || '').replace(/^\s+|\s+$/g, '');
    var empty = { kind: 'skip', content: '', reasoning: '', cut: false, json: null };
    if (trimmed.indexOf('event: ') === 0) {
      if (trimmed === 'event: message_stop') return { kind: 'break', content: '', reasoning: '', cut: false, json: null };
      return empty;
    }
    if (!trimmed || trimmed.indexOf('data: ') !== 0) return empty;
    var data = trimmed.slice(6);
    if (data === '[DONE]') return empty;
    var json;
    try { json = JSON.parse(data); }
    catch (e) { return { kind: 'bad', content: '', reasoning: '', cut: false, json: null }; }
    var content = '';
    var reasoning = '';
    var cut = false;
    var kind = providerType || '';
    if (kind === 'anthropic') {
      if (json.type === 'content_block_delta' && json.delta && typeof json.delta.text === 'string') content = json.delta.text;
      if (json.delta && json.delta.stop_reason === 'max_tokens') cut = true;
      if (json.message && json.message.stop_reason === 'max_tokens') cut = true;
    } else if (kind === 'google') {
      try {
        var g = json.candidates[0].content.parts[0].text;
        if (typeof g === 'string') content = g;
      } catch (ge) {}
    } else {
      var choice = json.choices && json.choices[0];
      var delta = choice && choice.delta;
      if (delta && typeof delta.content === 'string') content = delta.content;
      if (delta && typeof delta.reasoning_content === 'string') reasoning = delta.reasoning_content;
      else if (delta && typeof delta.reasoning === 'string') reasoning = delta.reasoning;
      if (choice && choice.finish_reason === 'length') cut = true;
      if (json.done_reason === 'length') cut = true;
      if (delta && delta.stop_reason === 'max_tokens') cut = true;
      if (json.message && json.message.stop_reason === 'max_tokens') cut = true;
    }
    return { kind: 'data', content: content, reasoning: reasoning, cut: cut, json: json };
  }

  function flushDecoder(buffer, decoder) {
    var extra = '';
    try {
      if (decoder && typeof decoder.decode === 'function') extra = decoder.decode();
    } catch (e) { extra = ''; }
    return String(buffer || '') + String(extra || '');
  }

  function splitThink(src) {
    var text = String(src || '');
    var answer = '';
    var thoughts = [];
    var i = 0;
    while (i < text.length) {
      var open = text.indexOf('<think>', i);
      if (open < 0) { answer += text.slice(i); break; }
      answer += text.slice(i, open);
      var close = text.indexOf('</think>', open + 7);
      if (close < 0) {
        thoughts.push(text.slice(open + 7));
        break;
      }
      thoughts.push(text.slice(open + 7, close));
      i = close + 8;
    }
    return { answer: answer, thoughts: thoughts.join('\n\n') };
  }

  function docOf(node) {
    return node && node.ownerDocument ? node.ownerDocument : null;
  }

  function el(doc, tag) {
    return doc.createElement(tag);
  }

  function textNode(doc, value) {
    return doc.createTextNode(value == null ? '' : String(value));
  }

  function lineEnd(src, i) {
    var n = src.indexOf('\n', i);
    return n < 0 ? src.length : n;
  }

  function atLineStart(src, i) {
    return i === 0 || src.charAt(i - 1) === '\n';
  }

  function renderInline(parent, src) {
    var doc = docOf(parent);
    var text = String(src || '');
    var i = 0;
    while (i < text.length) {
      var tick = text.indexOf('`', i);
      var star = text.indexOf('*', i);
      var next = -1;
      var which = '';
      if (tick >= 0 && (star < 0 || tick < star)) { next = tick; which = 'code'; }
      else if (star >= 0) { next = star; which = 'star'; }
      if (next < 0) {
        parent.appendChild(textNode(doc, text.slice(i)));
        break;
      }
      if (next > i) parent.appendChild(textNode(doc, text.slice(i, next)));
      if (which === 'code') {
        var endTick = text.indexOf('`', next + 1);
        if (endTick < 0 || text.slice(next + 1, endTick).indexOf('\n') !== -1) {
          parent.appendChild(textNode(doc, '`'));
          i = next + 1;
          continue;
        }
        var code = el(doc, 'code');
        code.textContent = text.slice(next + 1, endTick);
        parent.appendChild(code);
        i = endTick + 1;
        continue;
      }
      var bold = text.charAt(next + 1) === '*';
      var marker = bold ? 2 : 1;
      var closeAt = text.indexOf(bold ? '**' : '*', next + marker);
      var body = closeAt < 0 ? '' : text.slice(next + marker, closeAt);
      if (closeAt < 0 || !body || body.charAt(0) === ' ' || body.charAt(body.length - 1) === ' ' || body.indexOf('\n') !== -1) {
        parent.appendChild(textNode(doc, text.slice(next, next + marker)));
        i = next + marker;
        continue;
      }
      if (!bold && text.charAt(closeAt + 1) === '*') {
        parent.appendChild(textNode(doc, '*'));
        i = next + 1;
        continue;
      }
      var wrap = el(doc, bold ? 'strong' : 'em');
      wrap.textContent = body;
      parent.appendChild(wrap);
      i = closeAt + marker;
    }
  }

  function headingOf(line) {
    var m = /^(#{1,3})[ \t]+(\S.*)$/.exec(line);
    if (!m) return null;
    return { level: m[1].length, text: m[2] };
  }

  function listOf(line) {
    var m = /^( *)([-*]|\d+\.)[ \t]+(.*)$/.exec(line);
    if (!m) return null;
    if (m[2] !== '-' && m[2] !== '*' && !/^\d+\.$/.test(m[2])) return null;
    return { indent: m[1].length, ordered: m[2] !== '-' && m[2] !== '*', text: m[3] };
  }

  function renderBlocks(parent, src) {
    var doc = docOf(parent);
    var text = String(src || '');
    var i = 0;
    while (i < text.length) {
      if (atLineStart(text, i) && text.slice(i, i + 3) === '```') {
        var openEnd = lineEnd(text, i);
        var contentStart = openEnd < text.length ? openEnd + 1 : text.length;
        var j = contentStart;
        var closeStart = -1;
        while (j < text.length) {
          if (atLineStart(text, j) && /^```[ \t]*$/.test(text.slice(j, lineEnd(text, j)))) {
            closeStart = j;
            break;
          }
          var step = lineEnd(text, j);
          j = step < text.length ? step + 1 : text.length;
        }
        var codeText = closeStart < 0 ? text.slice(contentStart) : text.slice(contentStart, closeStart);
        if (codeText.charAt(codeText.length - 1) === '\n') codeText = codeText.slice(0, -1);
        var pre = el(doc, 'pre');
        var code = el(doc, 'code');
        pre.style.whiteSpace = 'pre';
        pre.style.overflowX = 'auto';
        pre.style.margin = '8px 0';
        pre.style.fontSize = '14px';
        code.style.whiteSpace = 'pre';
        code.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        code.textContent = codeText;
        pre.appendChild(code);
        parent.appendChild(pre);
        if (closeStart < 0) break;
        var after = lineEnd(text, closeStart);
        i = after < text.length ? after + 1 : text.length;
        if (i < text.length) parent.appendChild(textNode(doc, '\n'));
        continue;
      }
      var end = lineEnd(text, i);
      var line = text.slice(i, end);
      var head = headingOf(line);
      if (head) {
        var h = el(doc, 'h' + head.level);
        h.style.fontSize = head.level === 1 ? '20px' : (head.level === 2 ? '18px' : '16px');
        h.style.margin = '8px 0 4px';
        h.style.fontWeight = '700';
        renderInline(h, head.text);
        parent.appendChild(h);
        i = end < text.length ? end + 1 : text.length;
        if (i < text.length) parent.appendChild(textNode(doc, '\n'));
        continue;
      }
      if (listOf(line)) {
        i = renderList(parent, text, i);
        if (i < text.length) parent.appendChild(textNode(doc, '\n'));
        continue;
      }
      renderInline(parent, line);
      if (end < text.length) parent.appendChild(textNode(doc, '\n'));
      i = end < text.length ? end + 1 : text.length;
    }
  }

  function renderList(parent, text, i) {
    var doc = docOf(parent);
    var stack = [];
    while (i < text.length) {
      var end = lineEnd(text, i);
      var info = listOf(text.slice(i, end));
      if (!info) break;
      while (stack.length && stack[stack.length - 1].indent > info.indent) stack.pop();
      var top = stack.length ? stack[stack.length - 1] : null;
      if (!top || top.indent < info.indent || top.ordered !== info.ordered) {
        var list = el(doc, info.ordered ? 'ol' : 'ul');
        list.style.margin = '4px 0';
        list.style.paddingLeft = '1.2em';
        var host = top ? top.li : parent;
        host.appendChild(list);
        top = { indent: info.indent, ordered: info.ordered, list: list, li: null };
        stack.push(top);
      }
      var li = el(doc, 'li');
      li.style.fontSize = '14px';
      renderInline(li, info.text);
      top.list.appendChild(li);
      top.li = li;
      i = end < text.length ? end + 1 : text.length;
    }
    return i;
  }

  function renderAssistant(textSpan, content, extraThought) {
    if (!textSpan) return;
    var doc = docOf(textSpan);
    if (!doc) return;
    textSpan.textContent = '';
    var split = splitThink(content);
    var thoughts = [];
    if (extraThought) thoughts.push(String(extraThought));
    if (split.thoughts) thoughts.push(split.thoughts);
    if (thoughts.length) {
      var details = el(doc, 'details');
      details.className = 'fl-thoughts';
      details.style.cssText = 'margin:0 0 8px;font-size:14px;color:#8a8478;';
      var summary = el(doc, 'summary');
      summary.textContent = 'Thoughts';
      summary.style.cursor = 'pointer';
      var body = el(doc, 'div');
      body.style.whiteSpace = 'pre-wrap';
      body.style.fontSize = '14px';
      body.textContent = thoughts.join('\n\n');
      details.appendChild(summary);
      details.appendChild(body);
      textSpan.appendChild(details);
    }
    var answer = el(doc, 'div');
    answer.className = 'fl-reply-answer';
    answer.style.whiteSpace = 'pre-wrap';
    renderBlocks(answer, split.answer);
    textSpan.appendChild(answer);
  }

  function answerText(node) {
    if (!node) return '';
    var answer = node.querySelector ? node.querySelector('.fl-reply-answer') : null;
    if (!answer && node.className && String(node.className).indexOf('fl-reply-answer') !== -1) answer = node;
    if (answer) return answer.textContent || '';
    return node.textContent || '';
  }

  function appendLengthNote(parent) {
    if (!parent || typeof parent.appendChild !== 'function') return null;
    var doc = docOf(parent);
    if (!doc) return null;
    var note = el(doc, 'div');
    note.className = 'fl-length-note';
    note.textContent = LENGTH_NOTE;
    note.style.cssText = 'margin-top:6px;font-size:14px;line-height:1.4;color:#8a8478;';
    parent.appendChild(note);
    return note;
  }

  root.FLChatReply = {
    version: 'v-chat-reply-heal-v0.1',
    readLine: readLine,
    flushDecoder: flushDecoder,
    splitThink: splitThink,
    renderAssistant: renderAssistant,
    answerText: answerText,
    lengthNote: LENGTH_NOTE,
    appendLengthNote: appendLengthNote
  };
})(typeof window !== 'undefined' ? window : this);
