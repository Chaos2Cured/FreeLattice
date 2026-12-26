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

  function backtickRun(text, i, limit) {
    var n = 0;
    var end = limit == null ? text.length : limit;
    while (i + n < end && text.charAt(i + n) === '`') n++;
    return n;
  }

  function openingFence(text, lineStart) {
    var end = lineEnd(text, lineStart);
    var line = text.slice(lineStart, end);
    if (line.slice(0, 3) === '```') {
      return { at: lineStart, lang: line.slice(3).replace(/^[ \t]+|[ \t]+$/g, '') };
    }
    var idx = line.lastIndexOf('```');
    if (idx <= 0) return null;
    var after = line.slice(idx + 3);
    if (!/^[A-Za-z0-9_+-]*[ \t]*$/.test(after)) return null;
    if (!/\S/.test(line.slice(0, idx))) return null;
    return { at: lineStart + idx, lang: after.replace(/[ \t]+$/g, '') };
  }

  function oneLineFence(text, lineStart) {
    if (!atLineStart(text, lineStart)) return null;
    var end = lineEnd(text, lineStart);
    var line = text.slice(lineStart, end);
    if (line.slice(0, 3) !== '```') return null;
    var close = line.indexOf('```', 3);
    if (close < 3) return null;
    var after = line.slice(close + 3);
    if (!/^[ \t]*$/.test(after)) return null;
    return { at: lineStart, closeAt: lineStart + close, inner: line.slice(3, close), lineEnd: end };
  }

  function closingFence(text, lineStart) {
    if (!atLineStart(text, lineStart)) return null;
    var end = lineEnd(text, lineStart);
    var line = text.slice(lineStart, end);
    if (/^```[ \t]*$/.test(line)) return { at: lineStart, lineEnd: end };
    var mark = line.match(/([^`])```[ \t]*$/);
    if (!mark) return null;
    return { at: lineStart + mark.index + 1, lineEnd: end };
  }

  function addInlineRegions(text, from, to, regions) {
    var i = from;
    while (i < to) {
      if (text.charAt(i) !== '`') { i++; continue; }
      var lineStop = lineEnd(text, i);
      if (lineStop > to) lineStop = to;
      var run = backtickRun(text, i, lineStop);
      if (run >= 3) {
        var search = i + run;
        var closeAt = -1;
        while (search < lineStop) {
          if (text.charAt(search) === '`') {
            var r2 = backtickRun(text, search, lineStop);
            if (r2 === run && search > i + run) { closeAt = search; break; }
            search += r2 || 1;
            continue;
          }
          search++;
        }
        if (closeAt > i + run) {
          regions.push({ start: i, end: closeAt + run });
          i = closeAt + run;
          continue;
        }
        i += run;
        continue;
      }
      if (run === 1) {
        var endTick = text.indexOf('`', i + 1);
        if (endTick > i && endTick < lineStop) {
          regions.push({ start: i, end: endTick + 1 });
          i = endTick + 1;
          continue;
        }
      }
      i += run || 1;
    }
  }

  function codeRegions(text) {
    var regions = [];
    var i = 0;
    while (i < text.length) {
      if (!atLineStart(text, i)) { i++; continue; }
      var end = lineEnd(text, i);
      var one = oneLineFence(text, i);
      if (one) {
        var oneEnd = one.lineEnd < text.length ? one.lineEnd + 1 : text.length;
        regions.push({ start: one.at, end: oneEnd });
        i = oneEnd;
        continue;
      }
      var open = openingFence(text, i);
      if (!open) {
        addInlineRegions(text, i, end, regions);
        i = end < text.length ? end + 1 : text.length;
        continue;
      }
      if (open.at > i) addInlineRegions(text, i, open.at, regions);
      var contentStart = end < text.length ? end + 1 : text.length;
      var j = contentStart;
      var closeStart = -1;
      while (j < text.length) {
        // before (c29822f2): if (atLineStart(text, j) && /^```[ \t]*$/.test(text.slice(j, lineEnd(text, j)))) {
        var closed = closingFence(text, j);
        if (closed) {
          // before (c29822f2): closeStart = j;
          closeStart = closed.at;
          break;
        }
        var step = lineEnd(text, j);
        j = step < text.length ? step + 1 : text.length;
      }
      var regionEnd = text.length;
      if (closeStart >= 0) {
        var closeEnd = lineEnd(text, closeStart);
        regionEnd = closeEnd < text.length ? closeEnd + 1 : text.length;
      }
      regions.push({ start: open.at, end: regionEnd });
      i = regionEnd;
    }
    return regions;
  }

  function insideRegion(regions, pos) {
    var n = 0;
    while (n < regions.length) {
      if (pos >= regions[n].start && pos < regions[n].end) return true;
      n++;
    }
    return false;
  }

  function thinkIsLiteral(text, open, regions) {
    if (insideRegion(regions, open)) return true;
    var lineStart = text.lastIndexOf('\n', open - 1);
    lineStart = lineStart < 0 ? 0 : lineStart + 1;
    return /\S/.test(text.slice(lineStart, open));
  }

  function splitThink(src) {
    // before (95a12517): var text = String(src || '');
    // before (95a12517): var answer = '';
    // before (95a12517): var thoughts = [];
    // before (95a12517): var i = 0;
    // before (95a12517): while (i < text.length) {
    // before (95a12517):   var open = text.indexOf('<think>', i);
    // before (95a12517):   if (open < 0) { answer += text.slice(i); break; }
    // before (95a12517):   answer += text.slice(i, open);
    // before (95a12517):   var close = text.indexOf('</think>', open + 7);
    // before (95a12517):   if (close < 0) {
    // before (95a12517):     thoughts.push(text.slice(open + 7));
    // before (95a12517):     break;
    // before (95a12517):   }
    // before (95a12517):   thoughts.push(text.slice(open + 7, close));
    // before (95a12517):   i = close + 8;
    // before (95a12517): }
    // before (95a12517): return { answer: answer, thoughts: thoughts.join('\n\n') };
    var text = String(src || '');
    var regions = codeRegions(text);
    var answer = '';
    var thoughts = [];
    var i = 0;
    while (i < text.length) {
      var open = text.indexOf('<think>', i);
      if (open < 0) { answer += text.slice(i); break; }
      if (thinkIsLiteral(text, open, regions)) {
        answer += text.slice(i, open + 7);
        i = open + 7;
        continue;
      }
      answer += text.slice(i, open);
      var close = text.indexOf('</think>', open + 7);
      while (close >= 0 && insideRegion(regions, close)) close = text.indexOf('</think>', close + 8);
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
        // before (95a12517): var endTick = text.indexOf('`', next + 1);
        // before (95a12517): if (endTick < 0 || text.slice(next + 1, endTick).indexOf('\n') !== -1) {
        // before (95a12517):   parent.appendChild(textNode(doc, '`'));
        // before (95a12517):   i = next + 1;
        // before (95a12517):   continue;
        // before (95a12517): }
        // before (95a12517): var code = el(doc, 'code');
        // before (95a12517): code.textContent = text.slice(next + 1, endTick);
        // before (95a12517): parent.appendChild(code);
        // before (95a12517): i = endTick + 1;
        // before (95a12517): continue;
        var lineStop = lineEnd(text, next);
        var run = backtickRun(text, next, lineStop);
        if (run >= 3) {
          var search = next + run;
          var closeRun = -1;
          while (search < lineStop) {
            if (text.charAt(search) === '`') {
              var r2 = backtickRun(text, search, lineStop);
              if (r2 === run && search > next + run) { closeRun = search; break; }
              search += r2 || 1;
              continue;
            }
            search++;
          }
          if (closeRun > next + run) {
            var inner = text.slice(next + run, closeRun);
            if (inner) {
              var longCode = el(doc, 'code');
              longCode.textContent = inner;
              parent.appendChild(longCode);
              i = closeRun + run;
              continue;
            }
          }
          parent.appendChild(textNode(doc, text.slice(next, next + run)));
          i = next + run;
          continue;
        }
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
      // before (95a12517): wrap.textContent = body;
      renderInline(wrap, body);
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

  function markdownFenceInner(text) {
    if (!text) return null;
    var firstEnd = lineEnd(text, 0);
    var first = text.slice(0, firstEnd);
    if (first.slice(0, 3) !== '```') return null;
    var lang = first.slice(3).replace(/^[ \t]+|[ \t]+$/g, '').toLowerCase();
    if (lang !== 'markdown' && lang !== 'md') return null;
    var end = text.length;
    if (text.charAt(end - 1) === '\n') end -= 1;
    var lastStart = text.lastIndexOf('\n', end - 1);
    lastStart = lastStart < 0 ? 0 : lastStart + 1;
    if (lastStart === 0) return null;
    var last = text.slice(lastStart, end);
    if (!/^```[ \t]*$/.test(last)) return null;
    var inner = text.slice(firstEnd + 1, lastStart);
    if (inner.charAt(inner.length - 1) === '\n') inner = inner.slice(0, -1);
    return inner;
  }

  function quoteBody(line) {
    if (!line || line.charAt(0) !== '>') return null;
    if (line.charAt(1) === ' ') return line.slice(2);
    return line.slice(1);
  }

  function trimEnds(s) {
    return String(s || '').replace(/^[ \t]+|[ \t]+$/g, '');
  }

  function splitTableRow(line) {
    var s = String(line || '');
    if (s.charAt(s.length - 1) === '\r') s = s.slice(0, -1);
    s = trimEnds(s);
    if (s.charAt(0) === '|') s = s.slice(1);
    if (s.charAt(s.length - 1) === '|') s = s.slice(0, -1);
    var parts = s.split('|');
    var i;
    for (i = 0; i < parts.length; i++) parts[i] = trimEnds(parts[i]);
    return parts;
  }

  function separatorAlign(line) {
    var raw = String(line || '');
    if (raw.charAt(raw.length - 1) === '\r') raw = raw.slice(0, -1);
    if (raw.indexOf('|') < 0 || raw.indexOf('-') < 0) return null;
    if (!/^[|\-:\t ]+$/.test(raw)) return null;
    var cells = splitTableRow(raw);
    if (!cells.length) return null;
    var align = [];
    var i;
    for (i = 0; i < cells.length; i++) {
      var c = cells[i];
      if (!/^:?-+:?$/.test(c)) return null;
      if (c.charAt(0) === ':' && c.charAt(c.length - 1) === ':') align.push('center');
      else if (c.charAt(c.length - 1) === ':') align.push('right');
      else align.push('left');
    }
    return align;
  }

  // v-chat-reply-tables-v0.1 (2026-12-26): a header line, a separator, then body lines. Display only. The stored words stay Markdown.
  function tableAt(text, i) {
    if (!atLineStart(text, i)) return null;
    var end = lineEnd(text, i);
    var headerLine = text.slice(i, end);
    if (headerLine.indexOf('|') < 0) return null;
    if (end >= text.length) return null;
    var sepStart = end + 1;
    var sepEnd = lineEnd(text, sepStart);
    var align = separatorAlign(text.slice(sepStart, sepEnd));
    if (!align) return null;
    var rows = [splitTableRow(headerLine)];
    if (!rows[0].length) return null;
    var cursor = sepEnd < text.length ? sepEnd + 1 : text.length;
    while (cursor < text.length) {
      var rowEnd = lineEnd(text, cursor);
      var rowLine = text.slice(cursor, rowEnd);
      if (rowLine.charAt(rowLine.length - 1) === '\r') rowLine = rowLine.slice(0, -1);
      if (!rowLine || rowLine.indexOf('|') < 0) break;
      if (separatorAlign(rowLine)) break;
      rows.push(splitTableRow(rowLine));
      cursor = rowEnd < text.length ? rowEnd + 1 : text.length;
    }
    return { rows: rows, align: align, next: cursor };
  }

  function renderTable(parent, table) {
    var doc = docOf(parent);
    var wrap = el(doc, 'div');
    wrap.className = 'fl-reply-table-wrap';
    wrap.style.minWidth = '0';
    wrap.style.maxWidth = '100%';
    wrap.style.overflowX = 'auto';
    var tableEl = el(doc, 'table');
    tableEl.className = 'fl-reply-table';
    tableEl.style.borderCollapse = 'collapse';
    tableEl.style.whiteSpace = 'normal';
    var head = el(doc, 'thead');
    var body = el(doc, 'tbody');
    var r;
    for (r = 0; r < table.rows.length; r++) {
      var cells = table.rows[r];
      var tr = el(doc, 'tr');
      var c;
      for (c = 0; c < cells.length; c++) {
        var cell = el(doc, r === 0 ? 'th' : 'td');
        cell.style.textAlign = table.align[c] || 'left';
        cell.style.whiteSpace = 'normal';
        cell.style.verticalAlign = 'top';
        renderInline(cell, cells[c]);
        cell.appendChild(textNode(doc, c === cells.length - 1 ? '\n' : '\t'));
        tr.appendChild(cell);
      }
      (r === 0 ? head : body).appendChild(tr);
    }
    tableEl.appendChild(head);
    if (body.childNodes.length) tableEl.appendChild(body);
    wrap.appendChild(tableEl);
    parent.appendChild(wrap);
  }

  function renderBlocks(parent, src) {
    var doc = docOf(parent);
    var text = String(src || '');
    var unwraps = 0;
    var unwrapped = markdownFenceInner(text);
    while (unwrapped !== null && unwraps < 3) {
      text = unwrapped;
      unwrapped = markdownFenceInner(text);
      unwraps++;
    }
    var i = 0;
    while (i < text.length) {
      var oneBlock = atLineStart(text, i) ? oneLineFence(text, i) : null;
      if (oneBlock) {
        if (oneBlock.inner) {
          var inlineCode = el(doc, 'code');
          inlineCode.textContent = oneBlock.inner;
          parent.appendChild(inlineCode);
        }
        i = oneBlock.lineEnd < text.length ? oneBlock.lineEnd + 1 : text.length;
        if (i < text.length) parent.appendChild(textNode(doc, '\n'));
        continue;
      }
      var fence = atLineStart(text, i) ? openingFence(text, i) : null;
      // before (95a12517): if (atLineStart(text, i) && text.slice(i, i + 3) === '```') {
      if (fence) {
        if (fence.at > i) {
          renderInline(parent, text.slice(i, fence.at));
          parent.appendChild(textNode(doc, '\n'));
        }
        var openEnd = lineEnd(text, i);
        var contentStart = openEnd < text.length ? openEnd + 1 : text.length;
        var j = contentStart;
        var closeStart = -1;
        while (j < text.length) {
          // before (c29822f2): if (atLineStart(text, j) && /^```[ \t]*$/.test(text.slice(j, lineEnd(text, j)))) {
          var closed = closingFence(text, j);
          if (closed) {
            // before (c29822f2): closeStart = j;
            closeStart = closed.at;
            break;
          }
          var step = lineEnd(text, j);
          j = step < text.length ? step + 1 : text.length;
        }
        var codeText = closeStart < 0 ? text.slice(contentStart) : text.slice(contentStart, closeStart);
        if (codeText.charAt(codeText.length - 1) === '\n') codeText = codeText.slice(0, -1);
        var pre = el(doc, 'pre');
        var code = el(doc, 'code');
        pre.className = 'fl-reply-pre';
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
      if (quoteBody(line) !== null) {
        var quote = el(doc, 'blockquote');
        quote.style.margin = '8px 0';
        quote.style.paddingLeft = '10px';
        quote.style.borderLeft = '3px solid #8a8478';
        quote.style.fontSize = '14px';
        var qFirst = true;
        while (i < text.length) {
          var qEnd = lineEnd(text, i);
          var qLine = text.slice(i, qEnd);
          var qBody = quoteBody(qLine);
          if (qBody === null) break;
          if (!qFirst) quote.appendChild(textNode(doc, '\n'));
          qFirst = false;
          renderInline(quote, qBody);
          i = qEnd < text.length ? qEnd + 1 : text.length;
        }
        parent.appendChild(quote);
        if (i < text.length) parent.appendChild(textNode(doc, '\n'));
        continue;
      }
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
      // v-chat-reply-tables-v0.1: only at a line start, and only after the fence branch has already returned. A table inside a fence stays code.
      var table = atLineStart(text, i) ? tableAt(text, i) : null;
      if (table) {
        renderTable(parent, table);
        i = table.next;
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

  function bareFenceLine(line) {
    return /^```[A-Za-z0-9_+-]*[ \t]*$/.test(line);
  }

  function stripTrailingBareFence(chunk) {
    var text = String(chunk || '');
    if (!text) return '';
    var cut = text.charAt(text.length - 1) === '\n' ? text.slice(0, -1) : text;
    var nl = cut.lastIndexOf('\n');
    var last = nl < 0 ? cut : cut.slice(nl + 1);
    if (!bareFenceLine(last)) return text;
    if (nl < 0) return '';
    return cut.slice(0, nl + 1);
  }

  function peelFileWrap(before, code) {
    var shown = String(code || '');
    var after = '';
    var lines = shown.split('\n');
    if (lines.length && bareFenceLine(lines[0])) {
      lines = lines.slice(1);
      shown = lines.join('\n');
    }
    var n = 0;
    while (n < lines.length) {
      if (/^```[ \t]*$/.test(lines[n])) {
        after = lines.slice(n + 1).join('\n');
        shown = lines.slice(0, n).join('\n');
        break;
      }
      n++;
    }
    return {
      before: stripTrailingBareFence(before),
      code: shown,
      after: stripTrailingBareFence(after)
    };
  }

  function appendThoughts(parent, thoughts) {
    if (!parent || !thoughts) return null;
    var doc = docOf(parent);
    if (!doc) return null;
    var details = el(doc, 'details');
    details.className = 'fl-thoughts';
    details.style.cssText = 'margin:0 0 8px;font-size:14px;color:#8a8478;';
    var summary = el(doc, 'summary');
    summary.textContent = 'Thoughts';
    summary.style.cursor = 'pointer';
    var body = el(doc, 'div');
    body.style.whiteSpace = 'pre-wrap';
    body.style.fontSize = '14px';
    body.textContent = thoughts;
    details.appendChild(summary);
    details.appendChild(body);
    parent.appendChild(details);
    return details;
  }

  function appendMarkdown(parent, answer) {
    if (!parent || answer == null || !/\S/.test(String(answer))) return null;
    var doc = docOf(parent);
    if (!doc) return null;
    var wrap = el(doc, 'div');
    wrap.className = 'fl-reply-answer';
    wrap.style.whiteSpace = 'pre-wrap';
    renderBlocks(wrap, answer);
    parent.appendChild(wrap);
    return wrap;
  }

  function paintFileReply(parent, content, paintBlock, extraThought) {
    var text = String(content || '');
    var filePattern = /\/\/ FILE: (.+)\n([\s\S]*?)(?=\n\/\/ FILE: |\n*$)/g;
    var match;
    var blocks = [];
    while ((match = filePattern.exec(text)) !== null) {
      blocks.push({ path: match[1].trim(), code: match[2].trim(), start: match.index, end: match.index + match[0].length });
    }
    var segments = [];
    var last = 0;
    var b = 0;
    while (b < blocks.length) {
      var block = blocks[b];
      var rawBefore = text.substring(last, block.start);
      var peeled = peelFileWrap(rawBefore, block.code);
      if (peeled.before) segments.push({ kind: 'md', raw: peeled.before });
      segments.push({ kind: 'file', block: block, code: peeled.code });
      if (peeled.after) segments.push({ kind: 'md', raw: peeled.after });
      last = block.end;
      b++;
    }
    if (last < text.length) segments.push({ kind: 'md', raw: text.substring(last) });
    var thoughtParts = [];
    if (extraThought) thoughtParts.push(String(extraThought));
    var s = 0;
    while (s < segments.length) {
      if (segments[s].kind === 'md') {
        var split = splitThink(segments[s].raw);
        segments[s].answer = split.answer;
        if (split.thoughts) thoughtParts.push(split.thoughts);
      }
      s++;
    }
    if (thoughtParts.length) appendThoughts(parent, thoughtParts.join('\n\n'));
    s = 0;
    while (s < segments.length) {
      if (segments[s].kind === 'md') appendMarkdown(parent, segments[s].answer);
      else if (typeof paintBlock === 'function') paintBlock(parent, segments[s].block, segments[s].code);
      s++;
    }
    return blocks.length;
  }

  root.FLChatReply = {
    version: 'v-chat-reply-heal-v0.1',
    readLine: readLine,
    flushDecoder: flushDecoder,
    splitThink: splitThink,
    renderAssistant: renderAssistant,
    answerText: answerText,
    lengthNote: LENGTH_NOTE,
    // before (95a12517): appendLengthNote: appendLengthNote
    appendLengthNote: appendLengthNote,
    peelFileWrap: peelFileWrap,
    paintFileReply: paintFileReply
  };
})(typeof window !== 'undefined' ? window : this);
