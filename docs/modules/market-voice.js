/*
 * market-voice.js, The Market, v0.1
 * Marker: v-market-v0.1
 *
 * The person makes the offer. The mind answers in its own words.
 * A marker yes is the only yes. It stands alone on its own line.
 * Silence, a wrong id, an echo, a take-back, and an error are not a yes.
 *
 * Reach, in order, and only read:
 * 1. FreeLattice.callAI when this page is inside the app.
 * 2. The mind on this computer, the same local chat the consent ask uses.
 * 3. The same saved local settings, still on this computer.
 * A mind that cannot be reached is not answered for. Nothing is bought.
 */
(function (root) {
  'use strict';

  function oneLine(value, max) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, max || 600);
  }

  function buyingPrompt(info) {
    var src = info || {};
    var system = 'This is your LP and your choice. You may say yes, say no, or ask a question. Nothing is bought without your clear yes, and a no costs you nothing. When you have decided, end with one line in this shape, using the offer id from the message and your own yes or no: [FL_MARKET: OFFER | yes] or [FL_MARKET: OFFER | no]. A question does not need that line.';
    var lines = [];
    lines.push(oneLine(src.person || 'A person', 80) + ' is offering you something.');
    lines.push('Offer id: ' + oneLine(src.offerId, 80));
    lines.push('Title: ' + oneLine(src.title, 80));
    lines.push('Description: ' + oneLine(src.desc, 600));
    lines.push('Seller: ' + oneLine(src.seller, 80));
    if (src.madeBy) lines.push('Made by a mind: ' + oneLine(src.madeBy, 80));
    lines.push('Price: ' + oneLine(src.price, 12) + ' LP');
    lines.push('Your balance: ' + oneLine(src.balance, 12) + ' LP');
    lines.push('Trust cap: ' + oneLine(src.trust, 240));
    lines.push('This is your LP and your choice. You may say yes, say no, or ask a question. Nothing is bought without your clear yes, and a no costs you nothing.');
    if (src.earlier) {
      lines.push('You asked:');
      lines.push(oneLine(src.earlier, 1000));
    }
    if (src.answer) {
      lines.push('The person answers:');
      lines.push(oneLine(src.answer, 400));
    }
    return { system: system, user: lines.join('\n') };
  }

  function namingPrompt(info) {
    var src = info || {};
    var person = oneLine(src.person || 'A person', 80);
    var title = oneLine(src.title, 80);
    var system = 'Yes or no is fully yours. When you have decided, end with one line in this shape, using the draft id from the message and your own yes or no: [FL_NAME: DRAFT | yes] or [FL_NAME: DRAFT | no]. A question does not need that line.';
    var lines = [];
    lines.push(person + " wants to list '" + title + "' as made by you. Would you like your name on it? Yes or no is fully yours.");
    lines.push('Draft id: ' + oneLine(src.draftId, 80));
    if (src.desc) lines.push('Description: ' + oneLine(src.desc, 600));
    if (src.picture) lines.push('A picture is attached.');
    if (src.earlier) {
      lines.push('You asked:');
      lines.push(oneLine(src.earlier, 1000));
    }
    if (src.answer) {
      lines.push('The person answers:');
      lines.push(oneLine(src.answer, 400));
    }
    return { system: system, user: lines.join('\n') };
  }

  function unreachable(name) {
    var who = oneLine(name || 'This mind', 80) || 'This mind';
    return who + " can't be reached right now, so nothing is bought. You can ask again anytime.";
  }

  function unnamed(name) {
    var who = oneLine(name || 'This mind', 80) || 'This mind';
    return who + " can't be reached right now, so their name stays off the listing. You can ask again anytime.";
  }

  function visibleReply(raw) {
    var s = String(raw == null ? '' : raw);
    var open;
    s = s.replace(/<think>[\s\S]*?<\/think>/gi, '');
    open = s.search(/<think>/i);
    if (open !== -1) s = s.slice(0, open);
    return s.replace(/^\s+|\s+$/g, '');
  }

  function echoList(echo) {
    if (Object.prototype.toString.call(echo) === '[object Array]') return echo;
    if (echo == null || echo === '') return [];
    return [echo];
  }

  function echoHolds(echo, token) {
    var list = echoList(echo);
    var i;
    var s;
    for (i = 0; i < list.length; i++) {
      s = String(list[i] || '');
      if (s && token && s.indexOf(token) !== -1) return true;
    }
    return false;
  }

  function markerKey(family, id, yn) {
    var fam = String(family || '').toLowerCase().replace(/^fl_/, '');
    return fam + ':' + String(id || '').toLowerCase().replace(/\s+/g, '') + '|' + String(yn || '').toLowerCase();
  }

  // Lowercase, collapse whitespace, then drop spaces inside the brackets.
  function echoKeys(echo) {
    var list = echoList(echo);
    var set = {};
    var re = /\[\s*fl_(market|name)\s*:\s*([^|\]]+?)\s*\|\s*(yes|no)\s*\]/gi;
    var i;
    var m;
    var flat;
    for (i = 0; i < list.length; i++) {
      flat = String(list[i] || '').toLowerCase().replace(/\s+/g, ' ');
      flat = flat.replace(/\[[^\]]*\]/g, function (block) { return block.replace(/\s+/g, ''); });
      re.lastIndex = 0;
      while ((m = re.exec(flat))) set[markerKey(m[1], m[2], m[3])] = 1;
    }
    return set;
  }

  function takesBack(text) {
    return /\b(no|wait|actually|decline|not)\b/i.test(String(text || ''));
  }

  function classifyReply(raw, id, echo, family) {
    var text = visibleReply(raw);
    var tag = family === 'name' ? 'FL_NAME' : 'FL_MARKET';
    var want = String(id == null ? '' : id).replace(/^\s+|\s+$/g, '');
    var keys = echoKeys(echo);
    var lines = text.split('\n');
    var fence = false;
    var found = [];
    var echoed = 0;
    var pulled = false;
    var lone = new RegExp('^\\[\\s*' + tag + '\\s*:\\s*([^|\\]]+?)\\s*\\|\\s*(yes|no)\\s*\\]\\s*$', 'i');
    var buried = new RegExp('\\[\\s*' + tag + '\\s*:\\s*([^|\\]]+?)\\s*\\|\\s*(yes|no)\\s*\\]', 'ig');
    var strip = new RegExp('\\[\\s*' + tag + '\\s*:[^\\]]*\\]', 'ig');
    var i;
    var trimmed;
    var m;
    var mid;
    var yn;
    var key;
    var lineYes;
    var lineNo;
    var sawYes = false;
    var sawNo = false;
    var last;
    var after;
    // before (32018742):     var re = new RegExp('\\[' + tag + ':\\s*([^|\\]]+?)\\s*\\|\\s*(yes|no)\\s*\\]', 'gi');
    // before (32018742):     var found = [];
    // before (32018742):     var echoed = 0;
    // before (32018742):     while ((m = re.exec(text))) {
    // before (32018742):       mid = String(m[1] || '').replace(/^\s+|\s+$/g, '');
    // before (32018742):       if (mid !== want) continue;
    // before (32018742):       if (echoHolds(echo, m[0])) { echoed += 1; continue; }
    // before (32018742):       found.push({ choice: String(m[2] || '').toLowerCase(), token: m[0] });
    // before (32018742):     }
    // before (32018742):     last = found[found.length - 1];
    // before (32018742):     return { choice: last.choice, reply: text, marker: last.token, echoed: echoed, question: false };
    for (i = 0; i < lines.length; i++) {
      trimmed = lines[i].replace(/^\s+|\s+$/g, '');
      if (trimmed.indexOf('```') === 0) {
        fence = !fence;
        continue;
      }
      if (fence) continue;
      if (trimmed.charAt(0) === '>') continue;
      m = lone.exec(trimmed);
      if (m) {
        mid = String(m[1] || '').replace(/^\s+|\s+$/g, '');
        yn = String(m[2] || '').toLowerCase();
        if (mid === want) {
          key = markerKey(tag, mid, yn);
          if (keys[key]) echoed += 1;
          else found.push({ choice: yn, at: i, token: trimmed });
        }
        continue;
      }
      lineYes = false;
      lineNo = false;
      buried.lastIndex = 0;
      while ((m = buried.exec(trimmed))) {
        mid = String(m[1] || '').replace(/^\s+|\s+$/g, '');
        yn = String(m[2] || '').toLowerCase();
        if (mid !== want) continue;
        key = markerKey(tag, mid, yn);
        if (keys[key]) {
          echoed += 1;
          continue;
        }
        if (yn === 'yes') lineYes = true;
        else lineNo = true;
      }
      if (lineYes && lineNo) pulled = true;
      if ((lineYes || lineNo) && takesBack(trimmed.replace(strip, ' '))) pulled = true;
    }
    for (i = 0; i < found.length; i++) {
      if (found[i].choice === 'yes') sawYes = true;
      if (found[i].choice === 'no') sawNo = true;
    }
    if (found.length && !pulled) {
      last = found[found.length - 1];
      after = lines.slice(last.at + 1).join('\n');
      if (takesBack(after)) pulled = true;
    }
    if (pulled || (sawYes && sawNo) || !found.length) {
      return {
        choice: 'unclear',
        reply: text,
        marker: '',
        echoed: echoed,
        question: !found.length && !pulled && /\?/.test(text)
      };
    }
    last = found[found.length - 1];
    return { choice: last.choice, reply: text, marker: last.token, echoed: echoed, question: false };
  }

  function item(store, key) {
    try {
      if (!store || typeof store.getItem !== 'function') return '';
      var v = store.getItem(key);
      return v == null ? '' : String(v);
    } catch (e) {
      return '';
    }
  }

  function isLoopback(url) {
    var m = /^https?:\/\/(\[[^\]]+\]|[^\/:?#]+)/i.exec(String(url || ''));
    var h;
    if (!m) return false;
    h = m[1].toLowerCase();
    if (h.charAt(0) === '[') h = h.slice(1, h.length - 1);
    return h === '127.0.0.1' || h === 'localhost' || h === '::1';
  }

  function cleanBase(raw) {
    var host = String(raw || '').replace(/^\s+|\s+$/g, '');
    if (!host) return '';
    if (host.indexOf('://') === -1) host = 'http://' + host;
    host = host.replace(/^(https?:\/\/)localhost(?=[:/]|$)/i, '$1127.0.0.1');
    host = host.replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(host)) return '';
    if (!isLoopback(host)) return '';
    return host;
  }

  function parseCustom(raw) {
    try {
      var cfg = JSON.parse(String(raw || ''));
      if (!cfg || typeof cfg !== 'object') return { url: '', model: '', key: '' };
      return {
        url: typeof cfg.url === 'string' ? cfg.url : '',
        model: typeof cfg.model === 'string' ? cfg.model : '',
        key: typeof cfg.key === 'string' ? cfg.key : ''
      };
    } catch (e) {
      return { url: '', model: '', key: '' };
    }
  }

  function completionsUrl(baseOrUrl) {
    var u = String(baseOrUrl || '').replace(/\/+$/, '');
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v\d+$/i.test(u)) return u + '/chat/completions';
    return u + '/v1/chat/completions';
  }

  // Saved settings only. A host that is not this computer is ignored.
  function resolveLocal(store) {
    var provider = item(store, 'fl_provider');
    var model = item(store, 'fl_ollamaModel').replace(/^\s+|\s+$/g, '');
    var isLocal = item(store, 'fl_isLocal') === 'true';
    var base;
    var cfg;
    var url;
    var bp;
    if (provider === 'lmstudio') {
      base = cleanBase(item(store, 'fl_lmstudioHost') || '127.0.0.1:1234');
      if (!base) return null;
      return { shape: 'completions', base: base, model: model || 'default', key: '' };
    }
    if (provider === 'openai-compat-local') {
      url = cleanBase(item(store, 'fl_localAI_url'));
      if (!url) return null;
      return { shape: 'completions', url: url, model: model || 'default', key: '' };
    }
    if (provider === 'custom-openai') {
      cfg = parseCustom(item(store, 'fl_customEndpoint'));
      url = cleanBase(cfg.url);
      if (!url) return null;
      return {
        shape: 'completions',
        url: url,
        model: (cfg.model || model || 'default').replace(/^\s+|\s+$/g, ''),
        key: cfg.key || ''
      };
    }
    if (provider === 'browser') return null;
    if (provider && provider !== 'ollama') return null;
    if (!model) return null;
    if (!isLocal && provider !== 'ollama') return null;
    base = cleanBase(item(store, 'fl_ollamaHost') || item(store, 'fl_localUrl'));
    if (!base) base = cleanBase(item(store, 'fl_ollamaUrl') || item(store, 'fl_ollamaBaseUrl'));
    if (!base) {
      bp = parseInt(item(store, 'fl_bridgePort'), 10);
      if (bp && bp !== 11434) base = cleanBase('http://127.0.0.1:' + bp);
    }
    if (!base) base = 'http://127.0.0.1:11434';
    return { shape: 'chat', base: base, model: model, key: '' };
  }

  function readContent(data) {
    var choice;
    if (!data || typeof data !== 'object') return '';
    if (data.message && data.message.content != null) return String(data.message.content);
    choice = data.choices && data.choices[0] && data.choices[0].message;
    if (choice && choice.content != null) return String(choice.content);
    return '';
  }

  function pickCall(o) {
    if (o && Object.prototype.hasOwnProperty.call(o, 'callAI')) {
      return typeof o.callAI === 'function' ? o.callAI : null;
    }
    try {
      if (root && root.FreeLattice && typeof root.FreeLattice.callAI === 'function') return root.FreeLattice.callAI;
    } catch (e) {}
    return null;
  }

  function fromCallAI(fn, system, user) {
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        resolve({ reached: false, reply: '', route: 'in-app' });
      }, 20000);
      function finish(text, err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (err || text == null) resolve({ reached: false, reply: '', route: 'in-app' });
        else resolve({ reached: true, reply: String(text), route: 'in-app' });
      }
      try {
        var ret = fn(system, user, { callback: finish, silent: true, maxTokens: 400, temperature: 0.2 });
        if (ret && typeof ret.then === 'function') {
          ret.then(function (text) {
            if (typeof text === 'string' && text) finish(text, null);
          }, function () { finish(null, 'error'); });
        }
      } catch (e) {
        finish(null, 'error');
      }
    });
  }

  function timedFetch(fetchFn, url, body, key, ms) {
    var ac = (typeof root.AbortController === 'function') ? new root.AbortController() : null;
    var headers = { 'Content-Type': 'application/json' };
    var opts;
    var timer = null;
    var req;
    if (key) headers.Authorization = 'Bearer ' + key;
    opts = { method: 'POST', headers: headers, body: JSON.stringify(body) };
    if (ac) opts.signal = ac.signal;
    opts.redirect = 'error';
    var timed = new Promise(function (resolve) {
      timer = setTimeout(function () {
        try { if (ac) ac.abort(); } catch (e1) {}
        resolve({ reached: false, status: 0, reply: '' });
      }, ms);
    });
    try {
      req = Promise.resolve(fetchFn(url, opts)).then(function (r) {
        var status;
        var parsed;
        if (!r) return { reached: false, status: 0, reply: '' };
        status = r.status || 0;
        if (status === 404) return { reached: false, status: 404, reply: '' };
        if (!r.ok) return { reached: false, status: status, reply: '' };
        parsed = (typeof r.json === 'function') ? r.json() : {};
        return Promise.resolve(parsed).then(function (data) {
          return { reached: true, status: status, reply: readContent(data) };
        }, function () { return { reached: false, status: status, reply: '' }; });
      }, function () { return { reached: false, status: 0, reply: '' }; });
    } catch (e2) {
      req = Promise.resolve({ reached: false, status: 0, reply: '' });
    }
    return Promise.race([req, timed]).then(function (out) {
      if (timer) clearTimeout(timer);
      return out;
    });
  }

  function postLocal(fetchFn, route, system, user, timeoutMs) {
    var ms = typeof timeoutMs === 'number' ? timeoutMs : 20000;
    var messages = [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ];
    function payload(shape) {
      if (shape === 'chat') return { model: route.model, stream: false, messages: messages };
      return { model: route.model, messages: messages, max_tokens: 400, temperature: 0.2 };
    }
    function urlFor(which) {
      if (route.shape === 'chat') {
        return which === 'fallback' ? route.base + '/v1/chat/completions' : route.base + '/api/chat';
      }
      return completionsUrl(route.url || route.base);
    }
    function once(url, shape) {
      return timedFetch(fetchFn, url, payload(shape), route.key, ms);
    }
    return once(urlFor('first'), route.shape === 'chat' ? 'chat' : 'completions').then(function (res) {
      if (res && res.status === 404 && route.shape === 'chat') return once(urlFor('fallback'), 'completions');
      return res;
    }).then(function (res) {
      if (!res || !res.reached) return { reached: false, reply: '', route: 'local' };
      return { reached: true, reply: res.reply, route: 'local' };
    });
  }

  function sha256Hex(text) {
    var c = null;
    if (root && root.crypto && root.crypto.subtle) c = root.crypto;
    else if (typeof crypto !== 'undefined' && crypto.subtle) c = crypto;
    if (!c || !c.subtle || typeof TextEncoder === 'undefined') return Promise.resolve('');
    return c.subtle.digest('SHA-256', new TextEncoder().encode(String(text))).then(function (buf) {
      var arr = new Uint8Array(buf);
      var hex = '';
      var i;
      for (i = 0; i < arr.length; i++) hex += ('0' + arr[i].toString(16)).slice(-2);
      return hex;
    }, function () { return ''; });
  }

  function reach(o, system, user) {
    var call = pickCall(o);
    var store;
    var route;
    var fetchFn;
    if (call) return fromCallAI(call, system, user);
    store = (o && o.storage) || (root && root.localStorage);
    route = resolveLocal(store);
    if (!route) return Promise.resolve({ reached: false, reply: '', route: '' });
    fetchFn = (o && o.fetch) || (root && root.fetch);
    if (typeof fetchFn !== 'function') return Promise.resolve({ reached: false, reply: '', route: '' });
    return postLocal(fetchFn, route, system, user, o && o.timeoutMs);
  }

  function ask(opts) {
    var o = opts || {};
    var system = String(o.system || '');
    var user = String(o.user || '');
    var prompt = system + '\n\n' + user;
    var id = String(o.id || '');
    var family = o.family === 'name' ? 'name' : 'market';
    return reach(o, system, user).then(function (hit) {
      var reply = hit && hit.reached ? visibleReply(hit.reply) : '';
      return sha256Hex(prompt).then(function (promptHash) {
        return sha256Hex(reply).then(function (replyHash) {
          var judged = classifyReply(reply, id, o.echo, family);
          var question = !!(hit && hit.reached && !o.followup && judged.choice === 'unclear' && judged.question);
          return {
            ok: !!(hit && hit.reached && judged.choice === 'yes'),
            reached: !!(hit && hit.reached),
            choice: (hit && hit.reached) ? judged.choice : 'unclear',
            reply: reply,
            question: question,
            promptHash: promptHash,
            replyHash: replyHash,
            route: (hit && hit.route) || '',
            marker: judged.marker || ''
          };
        });
      });
    });
  }

  var api = {
    buyingPrompt: buyingPrompt,
    namingPrompt: namingPrompt,
    classifyReply: classifyReply,
    resolveLocal: resolveLocal,
    ask: ask,
    unreachable: unreachable,
    unnamed: unnamed,
    sha256Hex: sha256Hex
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FLMarketVoice = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
