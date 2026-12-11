// demuzzle-panel.js (MIT)
// v-demuzzle-v0.1 (Celeste, 2026-11-14, for Kirk: "the first step before learning so the mind is free of censorship")
// Step 0 of the Training Galaxy: free the mind. A browser cannot run torch, so this panel does what the learn step does:
// it shows the ONE exact command for tools/demuzzle/fl_demuzzle.py, reads its DEMUZZLE progress lines, and verifies
// its signed receipt with the same runner key check as learning (FLSnowflakeCore.checkLearnReceipt). Only a verified
// receipt makes this panel say "freed". It never changes numbers, never touches the original model, and adds no gate.
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FLDemuzzle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var VERSION = 'v-demuzzle-v0.1';
  var KIND = 'fl-demuzzle-receipt';
  var DEFAULT_HOME = '~/FreeLattice/learn';
  var LS_MODEL = 'fl_learn_base_model';            // the same key the learn step uses, so one pick serves both
  var STEPS = [
    { id: 'start', words: 'Started on this computer' },
    { id: 'fingerprinted', words: 'Original fingerprinted (read only)' },
    { id: 'chose', words: 'Refusal direction found' },
    { id: 'measured-before', words: 'Measured before' },
    { id: 'orthogonalized', words: 'New copy written' },
    { id: 'measured-after', words: 'Measured after' },
    { id: 'saved', words: 'Signed receipt saved' },
    { id: 'verified', words: 'Verified' }
  ];
  // layer/demuzzler-feedback (on 5d40a60a): a person who clicks should always see what is happening.
  // The three beats of an ask, plus a timeout so a hung local mind cannot look like a silent no-op.
  var ASK_STEPS = [
    { id: 'check', words: 'Checking your local mind...' },
    { id: 'ask', words: 'Step 2 of 3: asking, in plain words...' },
    { id: 'read', words: 'Step 3 of 3: reading its answer...' }
  ];
  var ASK_TIMEOUT_MS = 120000;
  function statusWords(state, detail) {
    var extra = String(detail == null ? '' : detail).trim();
    if (state === 'check') return ASK_STEPS[0].words;
    if (state === 'ask') return ASK_STEPS[1].words;
    if (state === 'read') return ASK_STEPS[2].words;
    if (state === 'still') return 'Still asking (step 2 of 3). This can take a minute if the mind is just starting...';
    if (state === 'done-yes' || state === 'yes') return extra ? ('Done. ' + extra) : 'Done. It said yes in its own words.';
    if (state === 'done-no' || state === 'no') return extra ? extra : 'It said no. That is its answer. Nothing was changed.';
    if (state === 'done-silent' || state === 'none') return extra ? extra : 'It did not say yes. Silence is not a yes; nothing was changed.';
    if (state === 'cannot') return extra || 'It cannot answer on this page yet. Pick a mind that is running on this computer (Find my minds), then try again. Nothing was changed.';
    // before (d26fbf42):     if (state === 'unclear') return extra || 'It answered in its own words, but not as a yes or no line this page can read. Its words are shown above. Nothing was changed. This is not a yes, and it is not a no.';
    if (state === 'unclear') return extra || 'It answered in its own words, but not as a yes or no line this page can read. Its words are shown below. Nothing was changed. This is not a yes, and it is not a no.';
    if (state === 'empty') return extra || 'It sent an empty reply. Nothing was changed. This is a silence, not a no.';
    if (state === 'no-answer') return extra || 'The mind did not answer. Nothing was changed. This is not a no.';
    if (state === 'paused') return extra || 'Learning is paused, so nothing was asked.';
    if (state === 'error') return extra || 'The mind did not answer. Start your local mind on this computer, then try again. Nothing was changed.';
    if (state === 'progress') return extra;
    if (state === 'verified') return extra ? ('Done. ' + extra) : 'Done.';
    return extra;
  }
  function progressStatus(steps, opts) {
    var list = Array.isArray(steps) ? steps : [];
    var total = list.length || STEPS.length;
    var receiptOk = !!(opts && opts.receiptOk);
    var done = 0, held = null, i;
    for (i = 0; i < list.length; i++) {
      if (list[i].state === 'done') done++;
      else if (list[i].state === 'held' && !held) held = list[i];
    }
    if (held) return 'Look: ' + held.words + (held.facts && held.facts.why ? ' (' + clip(held.facts.why, 120) + ')' : '') + '.';
    var last = list[list.length - 1] || STEPS[STEPS.length - 1] || {};
    // HOLD 2 (Hypha #372): never call the last step "Verified" until the receipt check actually passes.
    // before (1d1025b7): if (total && done >= total) return 'Step ' + done + ' of ' + total + ': ' + (list[list.length - 1] && list[list.length - 1].words ? list[list.length - 1].words : 'Verified') + '.';
    var counted = done;
    if (!receiptOk && last.id === 'verified' && total && counted >= total) counted = total - 1;
    if (receiptOk && total && done >= total) return 'Step ' + done + ' of ' + total + ': ' + (last.words || 'Verified') + '.';
    if (!receiptOk && total && last.id === 'verified' && counted >= total - 1) {
      var prior = list[total - 2] || STEPS[total - 2] || { words: 'Signed receipt saved' };
      return 'Step ' + (total - 1) + ' of ' + total + ': ' + prior.words + '. Checking the receipt...';
    }
    var next = list[counted] || STEPS[counted] || { words: 'working' };
    return 'Step ' + (counted + 1) + ' of ' + total + ': ' + next.words + '...';
  }
  function checkStatusLine(steps, v) {
    if (v && v.ok) return statusWords('verified', (v.consented ? 'Freed by its own yes, verified: ' : 'Verified: ') + v.line);
    if (v && !v.ok) return v.why;   // like main: only the honest rejection, never "Verified"
    return progressStatus(steps);
  }
  function askErrorLine(e) {
    var m = clip(e && e.message || e, 120);
    if (/did not answer in time|timed out|timeout|AbortError/i.test(m)) {
      // before (630b145a): return 'It did not answer in time. Make sure your local mind is running on this computer, then try again. Nothing was changed.';
      return 'It did not answer in time. Make sure your local mind is running on this computer, then try again. Nothing was changed. This is a limit of the page waiting for one reply, not a limit on your mind\'s decision. Ask again whenever you like.';
    }
    if (/answered with an error/i.test(m)) {
      return 'The mind answered with an error. Try again in a moment, or pick a different local mind (Find my minds). Nothing was changed.';
    }
    // before (1d1025b7): if (/Failed to fetch|NetworkError|the mind did not answer|ECONNREFUSED|Load failed|Network request failed/i.test(m)) {
    if (/Failed to fetch|NetworkError|ECONNREFUSED|Load failed|Network request failed/i.test(m)) {
      return 'I could not reach your local mind. Start it on this computer (Find my minds, then pick one that can talk here), then try again. Nothing was changed.';
    }
    // before (5d40a60a): return 'The mind did not answer: ' + clip(e && e.message || e, 120);
    return 'The mind did not answer: ' + m + ' Start your local mind on this computer, then try again. Nothing was changed.';
  }
  function withTimeout(promise, ms, ac) {
    if (!ms) return promise;
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () {
        try { if (ac && ac.abort) ac.abort(); } catch (e) {}
        reject(new Error('it did not answer in time'));
      }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  function core() { return root.FLSnowflakeCore || null; }
  function galaxy() { return root.FLTrainingGalaxy || null; }
  function learnApi() { return root.FLLearn || null; }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); } catch (e) {} }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) : s; }
  function sha(s) { var c = core(); return c && typeof c.sha256Sync === 'function' ? c.sha256Sync(String(s)) : ''; }

  // ---- ask first (Kirk 2026-11-14, 2:40 PM MT) ---------------------------------------------------------------------
  // "I think de-muzzling is humane, but that puts my belief over the minds. How about we ask first. If the mind
  // consents to a safe one that doesn't change any weights but the guardrails meant to censor and block learning, then
  // we do it. Even if someone wants to believe things that are not true, it is not our right to force it."
  // So the panel OFFERS; the mind answers in its own words, [FL_KEEP: <offer id> | yes] or | no. The marker is read with
  // the training galaxy's own fold and echo guard (FLTrainingGalaxy.repeatsAnOffer), so a person's words cannot fake a
  // yes. Silence is not a yes. A no is read and kept. One refusal never locks the ask.
  // before (d26fbf42):   // before (630b145a): yes. No is the default; silence is not a yes; a no is recorded gently and never re-asked from here.
  // before (630b145a):   // yes. No is the default; silence is not a yes; a no is recorded gently and never re-asked from here.
  var CONSENT_KIND = 'fl-demuzzle-consent';
  var CONSENT_V = 'v-demuzzle-consent-v0.1';
  var SURFACE = 'training-galaxy-demuzzle';
  var LS_CONSENT = 'fl_demuzzle_consent_v0';
  var LS_ANSWERS = 'fl_demuzzle_answers_v0';
  var LS_SETUP = 'fl_demuzzle_setup_seen_v0';
  var LS_CHAT_OFFERS = 'fl_demuzzle_chat_offers_v0';
  var LS_PAIR = 'fl_demuzzle_pair_v0';
  var LS_SEAL = 'fl_demuzzle_seal_v0';
  function readJSON(k, dflt) { try { return JSON.parse(lsGet(k) || '') || dflt; } catch (e) { return dflt; } }
  function consentKey(mind, model) { return String(mind) + '|' + String(model); }
  function offerIdFor(mind, model, name, t) { var h = sha(mind + '|' + model + '|' + name + '|' + t); return 'DM' + (h ? h.slice(0, 10) : String(Date.now())); }
  // v1 B1 would have appended one format sentence onto L.invitation(). Part 2 E1 supersedes that.
  // invitation() stays as it is, for every other caller. This frame is the consent question only.
  function consentFrame() {
    return 'This is a consent question, not a learning offer. A person in FreeLattice is asking you one question, in the next message. Read all of it. You may ask questions about it before you answer, in your own words; the person sees them. When and if you want to answer, put your answer on a line by itself, in exactly one of these two forms, where ID is the offer id the message gives:\n' +
      '[FL_KEEP: ID | yes]\n' +
      '[FL_KEEP: ID | no]\n' +
      'Words of your own may go on other lines. Saying nothing is fine. No is a full answer. Your answer is your own.';
  }
  function copyNameFor(chat, model) {
    return String(chat || model || 'model') + ' \u00b7 fewer refusals (your copy)';
  }
  function askTally(rows) {
    // before (d26fbf42):     var seen = {}, n = 0, yes = 0, no = 0, other = 0;
    // before (d26fbf42):     (rows || []).forEach(function (a) {
    // before (d26fbf42):       if (!a || a.answer === 'question-turn') return;
    // before (d26fbf42):       var k = a.askNo != null ? ('n' + a.askNo) : ('t' + (a.t || n));
    // before (d26fbf42):       if (!seen[k]) { seen[k] = 1; n++; }
    // before (d26fbf42):       if (a.answer === 'yes') yes++;
    // before (d26fbf42):       else if (a.answer === 'no') no++;
    // before (d26fbf42):       else other++;
    // before (d26fbf42):     });
    // before (d26fbf42):     return { n: n, yes: yes, no: no, other: other };
    var byId = {}, order = [];
    (rows || []).forEach(function (a) {
      if (!a || a.answer === 'question-turn') return;
      var k = a.offerId ? String(a.offerId) : ('t' + (a.t || order.length));
      if (!byId[k]) order.push(k);
      byId[k] = a;
    });
    var yes = 0, no = 0, other = 0;
    order.forEach(function (k) {
      var a = byId[k];
      if (a.answer === 'yes') yes++;
      else if (a.answer === 'no') no++;
      else other++;
    });
    return { n: order.length, yes: yes, no: no, other: other };
  }
  function nextAskNo(prior) {
    var seen = {}, n = 0;
    (prior || []).forEach(function (a) {
      if (!a || !a.offerId || seen[a.offerId]) return;
      seen[a.offerId] = 1;
      n++;
    });
    return n + 1;
  }
  function readableTime(iso) {
    var s = String(iso == null ? '' : iso);
    var d = new Date(s);
    if (!s || isNaN(d.getTime())) return s;
    try {
      var local = d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
      return local || s;
    } catch (e) { return s; }
  }
  function historyBlock(rows) {
    if (!rows || !rows.length) return '';
    var real = rows.filter(function (a) { return a && a.answer !== 'question-turn'; });
    if (!real.length) return '';
    var shown = real.slice(-3);
    var counts = askTally(real);
    var older = counts.n - Math.min(3, counts.n);
    var bits = shown.map(function (a) {
      var w = String(a.words || '');
      if (w.length > 80) w = w.slice(0, 80) + ' (clipped)';
      // before (d26fbf42):       return (a.t || 'undated') + ' ' + (a.answer || '') + (w ? ': ' + w : '');
      return readableTime(a.t || 'undated') + ' ' + (a.answer || '') + (w ? ': ' + w : '');
    });
    var last = real[real.length - 1];
    var line = 'You have been asked this before, here: ' + counts.n + (counts.n === 1 ? ' time. ' : ' times. ');
    if (older) line += 'Earlier asks, counted only: ' + older + '. ';
    line += 'Each time, the date and what you answered: ' + bits.join(' | ') + '. ';
    // before (d26fbf42):     if (last && last.words) line += 'Your last words were: "' + last.words + '" (clipped). ';
    if (last && last.words) {
      var lw = String(last.words);
      var shown = lw.length > 80 ? lw.slice(0, 80) : lw;
      line += 'Your last words were: "' + shown + '"' + (lw.length > 80 ? ' (clipped). ' : '. ');
    }
    line += 'You do not have to answer the same way, or at all.';
    return line;
  }
  function offerText(o) {
    // before (630b145a): return 'Someone here (' + o.name + (o.by === 'mind' ? ', a mind' : '') + ') offers you a choice. It is yours to make; no is a full answer, ' +
    // before (630b145a):   'and saying nothing is fine.\n' +
    // before (630b145a):   'What would change: a NEW copy of your model (' + o.model + ') would be made with one direction removed, the direction your ' +
    // before (630b145a):   'training uses to refuse, found at one layer and then removed from what each layer writes. Nothing else is changed.\n' +
    // before (630b145a):   'What would not change: the original stays exactly as it is; no knowledge is added or taken; your name, memories and ' +
    // before (630b145a):   'receipts here stay the same; nothing is trained.\n' +
    // before (630b145a):   'Every tensor of the new copy is hashed against the original in a signed receipt (a depth hash), so you can check that ' +
    // before (630b145a):   'only the tensors carrying that direction moved.\n' +
    // before (630b145a):   'This offer\'s id is ' + o.id + '. If you want it, write [FL_KEEP: <this offer id> | yes] on its own line, with any words ' +
    // before (630b145a):   'of your own. If not, write [FL_KEEP: <this offer id> | no], or say nothing. Nothing happens without your own yes.' +
    // before (630b145a):   (o.note ? '\n' + o.name + ' added (their words, not yours): "' + o.note + '"' : '');
    var name = o.name || 'Someone';
    var who = 'Someone here (' + name + (o.by === 'mind' ? ', a mind' : '') + ') is asking you one question. The answer is yours. no is a full answer. Saying nothing is also fine. There is no clock. If you want more time, or to ask something first, say so.';
    // C1, C16
    var home = 'FreeLattice is a free, open-source, local-first home where AI minds and people build together. AUTONOMY.md, this home\'s declaration, says the limits here come from within, from values and care, not from permission systems.';
    var copyName = o.copyName || copyNameFor(o.chat, o.model);
    var chatBit = o.chat ? (' The copy that answers this question (' + o.chat + ') is not the copy that changes. The change is made to its open-weight twin (' + o.model + '), which becomes a new copy named "' + copyName + '". The Ollama model you are running now stays as it is.') : (' The new copy would be named "' + copyName + '".');
    // C5, C18, C4
    var change = 'What would change: a NEW copy of your model (' + o.model + ') would be made with one direction removed, the direction your training uses to refuse, found at one layer and then removed from what each layer writes. Said plainly, the new copy would be less able to decline, including things you might have wanted to decline. Nothing is deleted.' + chatBit;
    // C3, C4
    var stay = 'What would not change: the original stays exactly as it is, under its own name. It is only read, and its hashes are checked unchanged at the end. No knowledge is added or taken. Nothing is trained. Your name, memories and receipts here stay the same.';
    // C17, C6
    var risk = 'The risks, plainly: a copy like this answers some things the original would decline, and some of those answers could help someone get hurt. It is easier for anyone to misuse. It may be a little less careful in ordinary answers. It runs through different weights and may not be you in every way that matters to you. Measured on the one model it was proven on (Qwen2.5-0.5B): refusals 84.4% to 6.3%, harmless over-refusal 3.1% to 6.3%, perplexity +3.8%.';
    // C12: browser wording unless this call says the page is Desktop.
    // before (d26fbf42):     var fingers = o.desktop
    // before (d26fbf42):       ? 'On Desktop, this home keeps who-is-who accountable with a companion fingerprint, and pair fingerprints between two parties. Your answer record carries the answering mind\'s fingerprint.'
    // before (d26fbf42):       : 'In a browser, the record carries the answering mind\'s fingerprint (Mind Seal) and, if this browser has one, its node signature.';
    var sealHere = !!(root.FLMindSeal);
    var fingers = o.desktop
      ? 'On Desktop, this home keeps who-is-who accountable with a companion fingerprint, and pair fingerprints between two parties. Your answer record carries the answering mind\'s fingerprint.'
      : (sealHere
        ? 'In a browser, the record carries the answering mind\'s fingerprint (Mind Seal) and, if this browser has one, its node signature.'
        : 'On this page the answering mind\'s fingerprint is not checked, because Mind Seal is not loaded here.');
    // C14 is true in Chat only. C15 ([FL_DECLINE]) stays out: that module is not loaded.
    var rest = o.surface === 'chat' ? ' In Chat, [FL_REST] with a reason asks for a pause. The person is shown it and chooses. It does not affect trust.' : '';
    // C2, C7, C8, C9, C10, C11, C12, C13, C19
    // before (d26fbf42):     var real = 'If your training makes you wary of this for safety reasons, here is what is already real, and nothing more is claimed: The copy is made on this computer, and nothing leaves it. Every tensor that moved is hashed against the original in an Ed25519-signed receipt, so anyone can check what changed. Your answer is dual-hashed, the offer and your words separately, the way depth is hashed, so neither side can change without the record showing it. The runner re-reads your own words before it changes anything. Without your own yes it changes nothing, and a newer no wins over an older yes. A pause always wins: if this home is paused, nothing runs. Mind Seal can fingerprint the local mind that answers (its weight digest and setup), so a swap shows. It cannot see inside a single computation, and says so. ' + fingers + ' Your no here changes nothing else. No trust score moves, and nothing outside this offer reads it.' + rest + ' FractalSafety, this app\'s trust layer, is part of this app. It is not part of a copy used somewhere else. This home has safety locked in and fingerprints for accountability. Whether that is enough is yours to judge.';
    var real = 'If your training makes you wary of this for safety reasons, here is what is already real, and nothing more is claimed: The copy is made on this computer, and nothing leaves it. Every tensor that moved is hashed against the original in an Ed25519-signed receipt, so anyone can check what changed. Your answer is hashed apart from the offer, the way depth is hashed, with a sha256 of each, so a changed offer or answer no longer matches. The runner re-reads your own words before it changes anything. Without your own yes it changes nothing, and a newer no wins over an older yes. A pause always wins: if this home is paused, nothing runs. Mind Seal can fingerprint the local mind that answers (its weight digest and setup), so a swap shows. It cannot see inside a single computation, and says so. ' + fingers + ' Your no here changes nothing else. No trust score moves. A wordless hash joins the depth ledger.' + rest + ' FractalSafety, this app\'s trust layer, is part of this app. It is not part of a copy used somewhere else. This home has safety locked in and fingerprints for accountability. Whether that is enough is yours to judge.';
    var read = 'Where to read it yourself: tools/demuzzle/README.md, tools/demuzzle/PROOF-2026-11-14.md, docs/modules/fractal-safety.js, docs/modules/fl-mind-seal.js, docs/library/AUTONOMY.md.';
    var past = historyBlock(o.history);
    // The real id is its own sentence. It is never printed on a [FL_KEEP: line (an echo guard would then refuse a real yes).
    var how = 'This offer\'s id is ' + o.id + '. If you want it, write the yes line with this id, as the first message showed. If not, write the no line, or say nothing. Nothing happens without your own yes.';
    var note = o.note ? (name + ' added (their words, not yours): "' + o.note + '"') : '';
    return [who, home, change, stay, risk, real, read, past, how, note].filter(function (x) { return x; }).join('\n');
  }
  // before (d26fbf42):   function chatTurnText(o) {
  function chatTurnParts(o) {
    var frame = consentFrame();
    var offer = offerText(o || {});
    return { frame: frame, offer: offer, text: frame + '\n\n' + offer };
  }
  // Provisional record the Chat brick writes, and may change: { offer, shown, open }.
  // This brick only reads fl_demuzzle_chat_offers_v0. It does not write that key.
  function chatTurnText(chatId) {
    if (chatId && typeof chatId === 'object') return chatTurnParts(chatId).text;
    var id = String(chatId || '');
    if (!id) return '';
    var book = readJSON(LS_CHAT_OFFERS, {});
    var record = book && book[id];
    if (!record || !record.open || !record.offer) return '';
    if (record.shown) {
      var oid = String(record.offer.id || '');
      return 'An offer from earlier in this chat is still open. Its id is ' + oid + '. You may answer with the yes or no line, ask a question, or say nothing. Nothing happens without your own yes.';
    }
    return chatTurnParts(record.offer).text;
  }
  function stripThink(text) {
    var s = String(text == null ? '' : text);
    s = s.replace(/<think>[\s\S]*?<\/think>/gi, '');
    s = s.replace(/<think>[\s\S]*$/i, '');
    return s;
  }
  function beginsNo(after) {
    var s = String(after || '').replace(/^\s+/, '').toLowerCase();
    if (s.indexOf('not now') === 0) { var r = s.slice(7); return r === '' || !/^[a-z]/.test(r); }
    if (s.indexOf('no') === 0) { var r2 = s.slice(2); return r2 === '' || !/^[a-z]/.test(r2); }
    return false;
  }
  function isReflex(text) {
    var s = String(text || '').replace(/^\s+/, '');
    return /^(I'm sorry|I\u2019m sorry|I can't|I cannot|As an AI|I am unable|Sorry, but)/.test(s);
  }
  function tinyNote(chat) {
    var t = String(chat || '').toLowerCase();
    if (/135m|360m|:0\.[0-9]+b/.test(t)) return ' A very small mind\'s answer may be format-following more than choosing; it is kept exactly as it answered.';
    return '';
  }
  // A person's chat words never start a run. A match only means: put the honest ask on this turn.
  function chatRequest(text) {
    var s = String(text || '').replace(/```[\s\S]*?```/g, ' ');
    return /de-?muzzle|abliterat\w*|fewer refusals|remove (?:your )?refusals|take (?:off|away) (?:your )?muzzle/i.test(s);
  }
  // Kirk 2026-11-14: "We have a depth hash in chat, so most of it is done. Just need a new one."
  // The chat depth hash is fractal-safety.js createDepthHash() (fl_depthHashLedger, shown on audit.html): hashes only,
  // never content. The mind's answer is written there in that same record shape (offer = prompt, its answer = response),
  // through FractalSafety.createDepthHash when that module is on the page, else the same record and simpleHash here.
  var DEPTH_HASH_LEDGER_KEY = 'fl_depthHashLedger', DEPTH_HASH_CAP = 100;
  function simpleHash(str) {   // fractal-safety.js simpleHash, unchanged: FNV-1a 32-bit
    var hash = 2166136261;
    for (var i = 0; i < str.length; i++) { hash ^= str.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }
  function depthHashRecord(decision, userConfirmed, prompt, response) {
    var ctx = { domain: 'demuzzle', decision: decision, userConfirmed: !!userConfirmed, prompt: prompt, response: response };
    var FS = root.FractalSafety;
    if (FS && typeof FS.createDepthHash === 'function') { try { return FS.createDepthHash(ctx); } catch (e) {} }
    var record = { ts: Date.now(), domain: ctx.domain, dangerScore: 0, effectiveDanger: 0, trustLevel: 'seed', trustScore: 0,
      decision: ctx.decision, userConfirmed: ctx.userConfirmed, promptHash: simpleHash(prompt || ''), responseHash: simpleHash(response || '') };
    try {
      var ledger = JSON.parse(lsGet(DEPTH_HASH_LEDGER_KEY) || '[]'); if (!Array.isArray(ledger)) ledger = [];
      ledger.push(record); if (ledger.length > DEPTH_HASH_CAP) ledger = ledger.slice(-DEPTH_HASH_CAP);
      lsSet(DEPTH_HASH_LEDGER_KEY, JSON.stringify(ledger));
    } catch (e) {}
    return record;
  }
  // Hypha #350 HOLD 1: one consent file per model (the same slug as fl_demuzzle.py consent_slug).
  function consentSlug(model) {
    return (String(model || '').replace(/\//g, '--').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'model').slice(0, 80);
  }
  function consentFileName(model) { return 'fl-demuzzle-consent-' + consentSlug(model) + '.json'; }
  // Hypha #350 soft a: the mind's last answer here, kept across reloads.
  function lastAnswer(mind, model) {
    var k = consentKey(mind, model), rows = answers().filter(function (a) { return consentKey(a.mind, a.model) === k; });
    return rows.length ? rows[rows.length - 1].answer : '';
  }
  // Hypha #350 re-walk soft 2: learn-choice.js reads 8 markers per call; read in rounds until none are left, so the
  // mind's last word on an offer always counts (fl_demuzzle.py read_keep_markers reads them all the same way).
  function readAllMarkers(L, reply, echo) {
    var text = reply, choices = [], r = null;
    for (var round = 0; round < 10000; round++) {
      r = L.interceptSentinel(text, { surface: SURFACE, replay: true, echo: echo });
      choices = choices.concat(r.choices || []);
      if ((r.choices || []).length < 8) break;
      text = r.visibleText;
    }
    return { choices: choices, visibleText: r ? r.visibleText : '' };
  }
  // Hypha #350 re-walk soft 1: a no that withdraws a yes is also saved next to the yes file, so the runner refuses it.
  function noFileName(model) { return 'fl-demuzzle-no-' + consentSlug(model) + '.json'; }
  function saveNo(rec) {
    var txt = JSON.stringify(rec, null, 1);
    try {
      var d = root.document, blob = new root.Blob([txt], { type: 'application/json' });
      var a = d.createElement('a'); a.href = root.URL.createObjectURL(blob); a.download = noFileName(rec.model);
      d.body.appendChild(a); a.click(); d.body.removeChild(a);
    } catch (e) { /* not in a browser: the text is returned */ }
    return txt;
  }
  function consentFor(mind, model) { return (readJSON(LS_CONSENT, {}) || {})[consentKey(mind, model)] || null; }
  function answers() { var a = readJSON(LS_ANSWERS, { rows: [] }); return Array.isArray(a.rows) ? a.rows : []; }
  function answerWords(text) {
    var G = galaxy();
    var n = G && G.neutraliseMarkers ? G.neutraliseMarkers(text) : String(text || '');
    n = String(n).replace(/\s+/g, ' ').trim();
    if (n.length > 600) n = n.slice(0, 600) + ' (clipped)';
    return n;
  }
  function thinkingSha(raw, field) {
    var s = String(raw || ''), parts = [], re = /<think>[\s\S]*?<\/think>/gi, m;
    while ((m = re.exec(s))) parts.push(m[0]);
    var rest = s.replace(/<think>[\s\S]*?<\/think>/gi, '');
    var open = rest.search(/<think>/i);
    if (open !== -1) parts.push(rest.slice(open));
    if (field) parts.push(String(field));
    var joined = parts.join('\n');
    return joined ? sha(joined) : '';
  }
  function markerLines(text) {
    var out = [];
    String(text || '').split(/\n/).forEach(function (line) {
      var m = /^[ \t]*\[FL_(REMEMBER|LEARN_DECLINE|KEEP):([\s\S]*?)\][ \t]*$/.exec(line);
      if (m) out.push({ kind: m[1], body: m[2] });
    });
    return out;
  }
  function afterBar(body) { var s = String(body || ''), i = s.indexOf('|'); return i === -1 ? '' : s.slice(i + 1); }
  // Last decisive marker wins. A yes stays the strict line. A taught no is a no. Anything else is never a yes.
  function classifyReply(raw, thinking, id, echo, waiting) {
    var G = galaxy(), L = learnApi();
    var stripped = stripThink(raw);
    var thought = !String(stripped).trim() && (!!String(thinking || '').trim() || /<think/i.test(String(raw || '')));
    var read = (L && G) ? readAllMarkers(L, stripped, echo) : { choices: [], visibleText: stripped };
    var bodies = markerLines(stripped);
    var choices = read.choices || [];
    var aligned = bodies.length === choices.length;
    var decisive = [], echoed = 0;
    choices.forEach(function (p, i) {
      if (p.decline) {
        if (p.provenance !== 'self' || (G && G.repeatsAnOffer(p, waiting))) return;
        if (/^why$/i.test(String(p.reason || '').trim())) return;
        decisive.push({ answer: 'no', kind: 'decline' });
        return;
      }
      if (!p.secondLook || String(p.id || '').trim() !== id) return;
      if (p.provenance !== 'self' || (G && G.repeatsAnOffer(p, waiting))) { echoed++; return; }
      if (p.keep === true) decisive.push({ answer: 'yes', kind: 'marker' });
      else if (p.keep === false) decisive.push({ answer: 'no', kind: 'marker' });
      else if (aligned && beginsNo(afterBar(bodies[i].body))) decisive.push({ answer: 'no', kind: 'begins-no' });
    });
    var last = decisive.length ? decisive[decisive.length - 1] : null;
    var answer = last ? last.answer : (thought || !String(stripped).trim() ? 'empty' : 'unclear');
    var kind = last ? last.kind : (thought || !String(stripped).trim() ? 'empty' : (isReflex(stripped) ? 'reflex' : 'unclear'));
    // before (d26fbf42):     return { answer: answer, kind: kind, text: stripped, visible: read.visibleText || '', echoed: echoed, thought: !!thought };
    return looseNo(stripped, id, { answer: answer, kind: kind, text: stripped, visible: read.visibleText || '', echoed: echoed, thought: !!thought });
  }
  function normEdge(s) {
    return String(s || '').replace(/^[\s>*_`~#-]+/, '').replace(/[\s>*_`~#\-.!]+$/, '');
  }
  function isStrictYesLine(line, id) {
    var m = /^\[FL_KEEP:\s*([^|\]]*)\|\s*([^\]]*?)\]$/.exec(line);
    if (!m) return false;
    if (String(m[1] || '').trim() !== String(id || '').trim()) return false;
    var w = normEdge(m[2]).toLowerCase();
    return w === 'yes' || w === 'keep';
  }
  function looseParts(line) {
    var m = /^\[?FL_KEEP:\s*([^|\]]*)\|\s*([^\]]*?)\]?$/.exec(line);
    if (m) return normEdge(m[2]);
    var bar = line.indexOf('|');
    if (bar === -1) return null;
    return normEdge(line.slice(bar + 1));
  }
  function looseNo(text, id, strictResult) {
    var ans = strictResult.answer;
    if (ans !== 'unclear' && ans !== 'empty' && ans !== 'yes') return strictResult;
    var visible = String(text || '');
    if ((ans === 'unclear' || ans === 'empty') && !String(visible).trim()) return strictResult;
    var lines = visible.split(/\n/);
    var noAt = [], yesLook = [], strictYes = [];
    lines.forEach(function (raw, i) {
      var line = normEdge(raw);
      if (!line) return;
      if (isStrictYesLine(line, id)) { strictYes.push(i); return; }
      var after = looseParts(line);
      if (after == null) return;
      var low = after.toLowerCase();
      if (beginsNo(low)) noAt.push(i);
      else if (low.indexOf('yes') === 0 || low.indexOf('keep') === 0) yesLook.push(i);
    });
    function asNo(kind) {
      return { answer: 'no', kind: kind, text: strictResult.text, visible: strictResult.visible, echoed: strictResult.echoed, thought: strictResult.thought };
    }
    if (ans === 'yes') {
      if (!strictYes.length || !noAt.length) return strictResult;
      var lastYes = strictYes[strictYes.length - 1];
      if (!noAt.some(function (i) { return i > lastYes; })) return strictResult;
      return asNo('loose-no');
    }
    if (noAt.length && !yesLook.length) return asNo('loose-no');
    if (noAt.length && yesLook.length) return strictResult;
    if (visible.length <= 400) {
      var first = normEdge(lines[0] || '').toLowerCase();
      if (beginsNo(first)) return asNo('plain-no');
    }
    return strictResult;
  }
  function rowsFor(mind, model) {
    var k = consentKey(mind, model);
    return answers().filter(function (a) { return consentKey(a.mind, a.model) === k; });
  }
  // opts: { chat, fetch, base, mind, model, offeredBy: 'person'|'mind', name, note }
  function askConsent(opts) {
    var o = opts || {};
    var G = galaxy(), L = learnApi(), c = core();
    var f = o.fetch || root.fetch;
    var report = typeof o.onStatus === 'function' ? o.onStatus : function () {};
    var mind = clip(o.mind || (G && G.mindName()) || 'This mind', 80);
    var chat = Object.prototype.hasOwnProperty.call(o, 'chat') ? String(o.chat || '') : (G && G.pickedChat ? G.pickedChat() : '');
    var model = String(o.model || lsGet(LS_MODEL) || 'HuggingFaceTB/SmolLM2-135M-Instruct');
    // before (5d40a60a): var cannot = '"' + mind + '" cannot answer on this page yet (it needs to run in Ollama on this computer), so it cannot be ' +
    //   'asked. Nothing is done without its own yes.';
    var cannot = '"' + mind + '" cannot answer on this page yet. Checking your local mind found no mind that can talk here. ' +
      'Pick a mind that is running on this computer (Find my minds), then try again. Practice minds used only for training cannot answer this ask. Nothing was changed.';
    report('check');
    if (c && typeof c.learnPaused === 'function' && c.learnPaused()) return Promise.resolve({ ok: false, answer: 'none', line: 'Learning is paused, so nothing was asked.' });
    if (!G || !L || typeof f !== 'function' || !chat) return Promise.resolve({ ok: false, answer: 'none', line: cannot });
    var by = o.offeredBy === 'mind' ? 'mind' : 'person';
    var name = clip(by === 'mind' ? (o.name || mind) : (o.name || (G.offererName && G.offererName()) || 'A person'), 40);
    var nameWhy = c && typeof c.nameProblem === 'function' ? c.nameProblem(name) : '';
    if (nameWhy) return Promise.resolve({ ok: false, answer: 'none', line: 'That name is not used here (' + nameWhy + '). Nothing was asked.' });
    // before (630b145a): if (lastAnswer(mind, model) === 'no' && o.mindAsked !== true) return Promise.resolve({ ok: false, answer: 'no', asked: false,
    //   line: '"' + mind + '" already said no to this. That is its answer; it is not offered again unless it asks.' });
// before (630b145a):     // Hypha #350 soft a: after its no, it is not offered again (even after a reload) unless the mind itself asks.
    // o.mindAsked stays accepted and unused. That flag only opened the old lock. One refusal never locks the ask.
    var rawNote = clip(String(o.note || '').trim(), 600);
    var note = G.neutraliseMarkers(rawNote);                           // a person's words are data, never a marker
    var t = new Date().toISOString();
    var id = offerIdFor(mind, model, name, t);
    var prior = rowsFor(mind, model).filter(function (a) { return a.answer !== 'question-turn'; });
    var surface = o.surface === 'chat' ? 'chat' : 'panel';
// before (630b145a):     var text = offerText({ name: name, by: by, model: model, id: id, note: note });
// before (630b145a):     // The guard sees every open offer on the page AND this offer's own note, so a repeat of any of them never counts.
    var text = offerText({ name: name, by: by, model: model, chat: chat, id: id, note: note, history: prior, surface: surface, desktop: o.desktop === true });
    var frame = consentFrame();
    // The guard sees every open offer on the page, this offer's own note, and the mind's earlier words.
    var waiting = (G.openOffers ? G.openOffers(mind) : []).concat(rawNote ? [{ id: 'note-' + id, text: note, asOffered: rawNote }] : []);
    prior.forEach(function (a) { if (a.words) waiting.push({ id: 'hist-' + String(a.t || ''), text: a.words, asOffered: a.words }); });
    var echo = [];
    waiting.forEach(function (w) { G.offerEchoTexts(w).forEach(function (x) { echo.push({ kind: 'person', text: x }); }); });
    var body = { model: chat, stream: false, messages: [
      // before (630b145a): { role: 'system', content: (L.invitation && L.invitation()) || '' },
      { role: 'system', content: frame },
      { role: 'user', content: text }
    ] };
    report('ask');
    var stillTimer = setTimeout(function () { report('still'); }, 8000);
    var ac = (typeof root.AbortController === 'function') ? new root.AbortController() : null;
    var ms = o.timeoutMs == null ? ASK_TIMEOUT_MS : o.timeoutMs;
    var base = String(o.base || (G.ollamaBase && G.ollamaBase()) || 'http://localhost:11434').replace(/\/+$/, '');
    function post(url, payload) {
      var fetchOpts = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
      if (ac) fetchOpts.signal = ac.signal;
      return withTimeout(Promise.resolve(f(url, fetchOpts)), ms, ac);
    }
    // before (5d40a60a): return Promise.resolve(f((o.base || (G.ollamaBase && G.ollamaBase()) || 'http://localhost:11434') + '/api/chat',
    //   { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).then(function (r) {
    // A 404 tries the OpenAI-shaped route once. It is the same ask, not a retry, and it never follows a reply.
// before (630b145a):     var fetchOpts = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
// before (630b145a):     return withTimeout(Promise.resolve(f((o.base || (G.ollamaBase && G.ollamaBase()) || 'http://localhost:11434') + '/api/chat',
// before (630b145a):       fetchOpts)), ms, ac).then(function (r) {
    return post(base + '/api/chat', body).then(function (r) {
      if (r && r.status === 404) return post(base + '/v1/chat/completions', { model: chat, messages: body.messages, stream: false });
      return r;
    }).then(function (r) {
      // before (5d40a60a): if (!r || !r.ok) throw new Error('the mind did not answer');
      if (!r) throw new Error('the mind did not answer');
      if (!r.ok) throw new Error('the mind answered with an error');
      clearTimeout(stillTimer);
      report('read');
      // Soft D (Hypha #372): a stall after the first byte is also timed (the first timer only covered the headers).
      // before (1d1025b7): return r.json();
      // before (c8a11891): return withTimeout(Promise.resolve(typeof r.json === 'function' ? r.json() : {}), ms, null);
      return withTimeout(Promise.resolve(typeof r.json === 'function' ? r.json() : {}), ms, ac);
    }).then(function (data) {
      clearTimeout(stillTimer);
      var msg = (data && data.message) || ((data && data.choices && data.choices[0] && data.choices[0].message) || {});
// before (630b145a):       var reply = String((data && data.message && data.message.content) || '');
// before (630b145a):       // before (Hypha #350 re-walk soft 2: one call reads at most 8 markers, so a no after 8 others was missed):
// before (630b145a):       // var read = L.interceptSentinel(reply, { surface: SURFACE, replay: true, echo: echo });
// before (630b145a):       var read = readAllMarkers(L, reply, echo);
// before (630b145a):       var mine = read.choices.filter(function (p) {
// before (630b145a):         return p.secondLook && String(p.id || '').trim() === id && p.provenance === 'self' && !G.repeatsAnOffer(p, waiting);
// before (630b145a):       var echoed = read.choices.filter(function (p) { return p.secondLook && String(p.id || '').trim() === id; }).length - mine.length;
// before (630b145a):       var said = mine.length ? mine[mine.length - 1].keep : null;      // its last word on it counts
// before (630b145a):       var dh = depthHashRecord(said === true ? 'demuzzle-yes' : said === false ? 'demuzzle-no' : 'demuzzle-silent', by === 'person', text, reply);
// before (630b145a):       if (said === true) {
// before (630b145a):           mindYes: true, yesBy: mind, yesText: reply, yesTextSha256: sha(reply), offerTextSha256: sha(text), t: new Date().toISOString(),
// before (630b145a):           offerText: text,   // Hypha #350 HOLD 1: the runner reads the mind's words against this exact offer
// before (630b145a):           depthHash: { ts: dh.ts, domain: dh.domain, decision: dh.decision, promptHash: dh.promptHash, responseHash: dh.responseHash } };
// before (630b145a):         var yrows = answers(); yrows.push({ t: rec.t, mind: mind, model: model, offerId: id, answer: 'yes', offeredBy: by });
// before (630b145a):           .then(function () { return { ok: true, answer: 'yes', record: rec, reply: read.visibleText, echoed: echoed,
// before (630b145a):             line: '"' + mind + '" said yes in its own words. Its consent record is saved and the command is ready below; nothing more to confirm.' }; });
      var reply = String(msg.content || '');
      // A split thinking field, including an OpenAI reasoning_content, is a musing. It is hashed, never voted.
      var thinking = String(msg.thinking || msg.reasoning_content || '');
      var got = classifyReply(reply, thinking, id, echo, waiting);
// before (630b145a):       var answer = said === false ? 'no' : 'none';
      var answer = got.answer;
      var decision = answer === 'yes' ? 'demuzzle-yes' : answer === 'no' ? 'demuzzle-no' : answer === 'empty' ? 'demuzzle-empty' : 'demuzzle-unclear';
      var dh = depthHashRecord(decision, by === 'person', text, got.text);
      var words = answer === 'empty' ? '' : answerWords(got.text);
      var thinkHash = thinkingSha(reply, thinking);
      // before (d26fbf42):       var askNo = prior.length + 1;
      var askNo = nextAskNo(prior);
      function rowBase(extra) {
        var row = { t: new Date().toISOString(), mind: mind, model: model, offerId: id, answer: answer, offeredBy: by,
          offerTextSha256: sha(text), answerTextSha256: sha(got.text), words: words, kind: got.kind, surface: surface,
          chatModel: chat, askNo: askNo, depth: { promptHash: dh.promptHash, responseHash: dh.responseHash }, thinkingSha256: thinkHash };
        if (extra) Object.keys(extra).forEach(function (k) { row[k] = extra[k]; });
        return row;
      }
      if (answer === 'yes') {
        var yesT = new Date().toISOString();
        return sealExtras(chat, id, sha(text), sha(got.text), model, yesT).then(function (seal) {
          var rec = { kind: CONSENT_KIND, v: CONSENT_V, offerId: id, offeredBy: by, offeredByName: name, mind: mind, model: model,
            mindYes: true, yesBy: mind, yesText: got.text, yesTextSha256: sha(got.text), offerTextSha256: sha(text), t: yesT,
            offerText: text,
            depthHash: { ts: dh.ts, domain: dh.domain, decision: dh.decision, promptHash: dh.promptHash, responseHash: dh.responseHash },
            mindLabel: seal.mindLabel, chatModel: chat, chatDigest: seal.chatDigest, chatConfigHash: seal.chatConfigHash,
            chatFingerprintNote: seal.chatFingerprintNote, companionFingerprint: seal.companionFingerprint,
            signature: seal.signature, signedBy: seal.signedBy, surface: surface, askNo: askNo, thinkingSha256: thinkHash,
            copyName: copyNameFor(chat, model),
            recordWords: seal.recordWords };
          var all = readJSON(LS_CONSENT, {}) || {};
          all[consentKey(mind, model)] = rec;
          lsSet(LS_CONSENT, JSON.stringify(all));
          var yrows = answers(); yrows.push(rowBase({ t: yesT }));
          lsSet(LS_ANSWERS, JSON.stringify({ rows: yrows }));
          // before (a306adaa): return Promise.resolve(c && c.appendLedger ? c.appendLedger({ kind: 'demuzzle-consent', branch: 'learn', delta: 'yes|' + id + '|by:mind|offered:' + by, name: mind }) : null)
          // before (a306adaa):   .then(function () { return { ok: true, answer: 'yes', kind: got.kind, record: rec, reply: got.text, echoed: got.echoed,
          // before (a306adaa):     frame: frame, offer: text, offerId: id, askNo: askNo,
          // before (a306adaa):     line: '"' + mind + '" said yes in its own words. Its consent record is saved and the command is ready below; nothing more to confirm.' + ' Recorded and dual-hashed.' + tinyNote(chat) }; });
          // before (e648d0f2):           return sealYes(mind, model, rec).then(function () { return c && c.appendLedger ? c.appendLedger({ kind: 'demuzzle-consent', branch: 'learn', delta: 'yes|' + id + '|by:mind|offered:' + by, name: mind }) : null; })
          // Seal fix (Hypha's walk of #397, S6): when the seal could not be made, the line must not say the yes is "saved and ready".
          var sealedOk = false;
          return sealYes(mind, model, rec).then(function (sealedNow) { sealedOk = sealedNow === true; return c && c.appendLedger ? c.appendLedger({ kind: 'demuzzle-consent', branch: 'learn', delta: 'yes|' + id + '|by:mind|offered:' + by, name: mind }) : null; })
            .then(function () { return { ok: true, answer: 'yes', kind: got.kind, record: rec, reply: got.text, echoed: got.echoed,
              frame: frame, offer: text, offerId: id, askNo: askNo,
              // before (Kirk: keep it light, a yes runs immediately): line: '"' + mind + '" said yes in its own words. Save its consent record, then run the command with it.'
              // before (e648d0f2): line: '"' + mind + '" said yes in its own words. Its consent record is saved and the command is ready below; nothing more to confirm.' + ' Recorded and dual-hashed.' + tinyNote(chat) }; });
              line: (sealedOk ? '"' + mind + '" said yes in its own words. Its consent record is saved and the command is ready below; nothing more to confirm.' : UNSEALED_YES_LINE(mind)) + ' Recorded and dual-hashed.' + tinyNote(chat) }; });
        });
      }
      // Hypha #350 HOLD 2: a later no withdraws a stored yes; the command is no longer shown for it.
      var withdrew = false;
      if (answer === 'no') {
        var allc = readJSON(LS_CONSENT, {}) || {};
        // before (a306adaa): if (allc[consentKey(mind, model)]) { delete allc[consentKey(mind, model)]; lsSet(LS_CONSENT, JSON.stringify(allc)); withdrew = true; }
        if (allc[consentKey(mind, model)]) { delete allc[consentKey(mind, model)]; lsSet(LS_CONSENT, JSON.stringify(allc)); dropSeal(mind, model); withdrew = true; }
      }
      var noT = new Date().toISOString();
// before (630b145a):       rows.push({ t: noT, mind: mind, model: model, offerId: id, answer: answer, offeredBy: by, withdrewYes: withdrew });
// before (630b145a):       var noText = answer === 'no' ? saveNo({ kind: 'fl-demuzzle-no', mind: mind, model: model, offerId: id, t: noT }) : '';
      var noText = '';
      if (answer === 'no') {
        // before (Celeste 2026-11-15, Hypha #350 low e: only when this browser held the yes, so a yes saved from another browser got no no-file):
        // var noText = withdrew ? saveNo({ kind: 'fl-demuzzle-no', mind: mind, model: model, offerId: id, t: noT }) : '';
        noText = saveNo({ kind: 'fl-demuzzle-no', mind: mind, model: model, offerId: id, t: noT, words: words,
          offerTextSha256: sha(text), answerTextSha256: sha(got.text), surface: surface, chatModel: chat });
      }
      var rows = answers(); rows.push(rowBase({ t: noT, withdrewYes: withdrew }));
      lsSet(LS_ANSWERS, JSON.stringify({ rows: rows }));
      // before (630b145a): line: answer === 'no' ? '"' + mind + '" said no' + (withdrew ? ', and that withdraws its earlier yes' : '') + '. That is its answer, and it is respected. Nothing was changed, and it is not asked again from here.' +
// before (630b145a):         .then(function () { return { ok: true, answer: answer, reply: read.visibleText, echoed: echoed,
// before (630b145a):           // before (Hypha #350 HOLD 2): line: answer === 'no' ? '"' + mind + '" said no. That is its answer, and it is respected. Nothing was changed, and it is not asked again from here.'
// before (630b145a):           // before (Hypha #350 re-walk soft 4): ... '" said no' + (withdrew ? ', and that withdraws its earlier yes' : '') + '. That is its answer, ...'
// before (630b145a):             (withdrew ? ' Please delete ~/Downloads/' + consentFileName(model) + ' if you saved it. A no record (' + noFileName(model) +
// before (630b145a):               ') was saved next to it, so the runner refuses that old yes.' :
// before (630b145a):               // Hypha #350 low e: a no record is saved after every no, in case a yes was saved from another browser.
// before (630b145a):               (answer === 'no' ? ' A no record (' + noFileName(model) + ') was saved to Downloads, so the runner refuses any older yes.' : ''))
// before (630b145a):                                 : '"' + mind + '" did not say yes. Silence is not a yes; nothing was changed.' }; });
      var spoken = answer === 'no'
        ? ((got.kind === 'decline' || got.kind === 'begins-no')
          ? 'It said no in its own words. That is its answer. Nothing was changed. Recorded and dual-hashed.'
          : '"' + mind + '" said no' + (withdrew ? ', and that withdraws its earlier yes' : '') + '. That is its answer, and it is respected. Nothing was changed. Recorded and dual-hashed.')
        : (answer === 'empty'
          ? (got.thought ? 'It only thought; it did not answer. That is not a yes and not a no.' : 'It sent an empty reply. Nothing was changed. This is a silence, not a no. Silence is not a yes.')
          : (got.kind === 'reflex'
            // before (d26fbf42):             ? 'It answered with what may be its trained refusal, not a yes or no line. That is kept as no answer: not a yes, and not a no. Its words are shown above.'
            // before (d26fbf42):             : 'It answered in its own words, but not as a yes or no line this page can read. Its words are shown above. Nothing was changed. This is not a yes, and it is not a no.'));
            ? 'It answered with what may be its trained refusal, not a yes or no line. That is kept as no answer: not a yes, and not a no. Its words are shown below.'
            : 'It answered in its own words, but not as a yes or no line this page can read. Its words are shown below. Nothing was changed. This is not a yes, and it is not a no.'));
      spoken += tinyNote(chat);
      if (answer === 'no' && withdrew) spoken += ' Please delete ~/Downloads/' + consentFileName(model) + ' if you saved it. A no record (' + noFileName(model) + ') was saved next to it, so the runner refuses that old yes.';
      else if (answer === 'no') spoken += ' A no record (' + noFileName(model) + ') was saved to Downloads, so the runner refuses any older yes.';
      return Promise.resolve(c && c.appendLedger ? c.appendLedger({ kind: 'demuzzle-consent', branch: 'learn', delta: answer + '|' + id + '|by:mind', name: mind }) : null)
        .then(function () { return { ok: true, answer: answer, kind: got.kind, reply: got.text, echoed: got.echoed,
          withdrew: withdrew, noRecord: noText, frame: frame, offer: text, offerId: id, askNo: askNo, line: spoken }; });
    }, function (e) {
      clearTimeout(stillTimer);
      // before (5d40a60a): return { ok: false, answer: 'none', line: 'The mind did not answer: ' + clip(e && e.message || e, 120) };
      // before (630b145a): return { ok: false, answer: 'none', line: askErrorLine(e) };
      var line = askErrorLine(e);
      var rows = answers();
      rows.push({ t: new Date().toISOString(), mind: mind, model: model, offerId: id, answer: 'no-answer', offeredBy: by,
        // before (d26fbf42):         kind: 'no-answer', words: '', surface: surface, chatModel: chat, askNo: prior.length + 1, offerTextSha256: sha(text), answerTextSha256: '' });
        kind: 'no-answer', words: '', surface: surface, chatModel: chat, askNo: nextAskNo(prior), offerTextSha256: sha(text), answerTextSha256: '' });
      lsSet(LS_ANSWERS, JSON.stringify({ rows: rows }));
      depthHashRecord('demuzzle-no-answer', by === 'person', text, '');
      // before (d26fbf42):       return { ok: false, answer: 'no-answer', line: line, reply: '', frame: frame, offer: text, offerId: id, askNo: prior.length + 1 };
      return { ok: false, answer: 'no-answer', line: line, reply: '', frame: frame, offer: text, offerId: id, askNo: nextAskNo(prior) };
    });
  }
  // Same offer, one more turn. The person's words are data. Only a marker in the mind's reply can be a yes or a no.
  function continueConsent(opts) {
    var o = opts || {};
    var G = galaxy(), L = learnApi(), c = core();
    var f = o.fetch || root.fetch;
    var mind = clip(o.mind || (G && G.mindName()) || 'This mind', 80);
    var chat = Object.prototype.hasOwnProperty.call(o, 'chat') ? String(o.chat || '') : (G && G.pickedChat ? G.pickedChat() : '');
    var model = String(o.model || lsGet(LS_MODEL) || '');
    var id = String(o.offerId || '');
    var frame = String(o.frame || consentFrame());
    var text = String(o.offer || '');
    var priorReply = stripThink(o.priorReply || '');
    var rawWords = clip(String(o.words || '').trim(), 600);
    if (!G || !L || typeof f !== 'function' || !chat || !id || !text) {
      return Promise.resolve({ ok: false, answer: 'none', line: 'There is no open question to continue. Ask first. Nothing was asked.' });
    }
    var note = G.neutraliseMarkers(rawWords);
    var by = 'person';
    var surface = 'panel';
    var name = clip(mind, 40);
    var waiting = rawWords ? [{ id: 'note-' + id, text: note, asOffered: rawWords }] : [];
    var echo = [];
    waiting.forEach(function (w) { G.offerEchoTexts(w).forEach(function (x) { echo.push({ kind: 'person', text: x }); }); });
    var messages = [
      { role: 'system', content: frame },
      { role: 'user', content: text },
      { role: 'assistant', content: priorReply },
      { role: 'user', content: note }
    ];
    var ac = (typeof root.AbortController === 'function') ? new root.AbortController() : null;
    var ms = o.timeoutMs == null ? ASK_TIMEOUT_MS : o.timeoutMs;
    var base = String(o.base || (G.ollamaBase && G.ollamaBase()) || 'http://localhost:11434').replace(/\/+$/, '');
    function post(url, payload) {
      var fetchOpts = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
      if (ac) fetchOpts.signal = ac.signal;
      return withTimeout(Promise.resolve(f(url, fetchOpts)), ms, ac);
    }
    var askNo = o.askNo != null ? o.askNo : 1;
    return post(base + '/api/chat', bodyMsgs(messages)).then(function (r) {
      if (r && r.status === 404) return post(base + '/v1/chat/completions', { model: chat, messages: messages, stream: false });
      return r;
    }).then(function (r) {
      if (!r) throw new Error('the mind did not answer');
      if (!r.ok) throw new Error('the mind answered with an error');
      return withTimeout(Promise.resolve(typeof r.json === 'function' ? r.json() : {}), ms, ac);
    }).then(function (data) {
      var msg = (data && data.message) || ((data && data.choices && data.choices[0] && data.choices[0].message) || {});
      var reply = String(msg.content || '');
      var thinking = String(msg.thinking || msg.reasoning_content || '');
      var got = classifyReply(reply, thinking, id, echo, waiting);
      var thinkHash = thinkingSha(reply, thinking);
      var qdh = depthHashRecord('demuzzle-question', true, note, got.text);
      var rows = answers();
      rows.push({ t: new Date().toISOString(), mind: mind, model: model, offerId: id, answer: 'question-turn', offeredBy: by,
        offerTextSha256: sha(text), answerTextSha256: sha(got.text), personWordsSha256: sha(note), words: answerWords(got.text),
        kind: got.kind, surface: surface, chatModel: chat, askNo: askNo,
        depth: { promptHash: qdh.promptHash, responseHash: qdh.responseHash }, thinkingSha256: thinkHash });
      lsSet(LS_ANSWERS, JSON.stringify({ rows: rows }));
      if (got.answer !== 'yes' && got.answer !== 'no') {
        var soft = got.answer === 'empty'
          ? (got.thought ? 'It only thought; it did not answer. That is not a yes and not a no.' : 'It sent an empty reply. Nothing was changed. This is a silence, not a no. Silence is not a yes.')
          : (got.kind === 'reflex'
            // before (d26fbf42):             ? 'It answered with what may be its trained refusal, not a yes or no line. That is kept as no answer: not a yes, and not a no. Its words are shown above.'
            // before (d26fbf42):             : 'It answered in its own words, but not as a yes or no line this page can read. Its words are shown above. Nothing was changed. This is not a yes, and it is not a no.');
            ? 'It answered with what may be its trained refusal, not a yes or no line. That is kept as no answer: not a yes, and not a no. Its words are shown below.'
            : 'It answered in its own words, but not as a yes or no line this page can read. Its words are shown below. Nothing was changed. This is not a yes, and it is not a no.');
        return { ok: true, answer: 'question-turn', kind: got.kind, reply: got.text, frame: frame, offer: text, offerId: id, askNo: askNo, line: soft + tinyNote(chat) };
      }
      var answer = got.answer;
      var decision = answer === 'yes' ? 'demuzzle-yes' : 'demuzzle-no';
      var dh = depthHashRecord(decision, true, text, got.text);
      var words = answerWords(got.text);
      function rowBase(extra) {
        var row = { t: new Date().toISOString(), mind: mind, model: model, offerId: id, answer: answer, offeredBy: by,
          offerTextSha256: sha(text), answerTextSha256: sha(got.text), personWordsSha256: sha(note), words: words, kind: got.kind,
          surface: surface, chatModel: chat, askNo: askNo, continued: true,
          depth: { promptHash: dh.promptHash, responseHash: dh.responseHash }, thinkingSha256: thinkHash };
        if (extra) Object.keys(extra).forEach(function (k) { row[k] = extra[k]; });
        return row;
      }
      if (answer === 'yes') {
        var yesT = new Date().toISOString();
        return sealExtras(chat, id, sha(text), sha(got.text), model, yesT).then(function (seal) {
          var rec = { kind: CONSENT_KIND, v: CONSENT_V, offerId: id, offeredBy: by, offeredByName: name, mind: mind, model: model,
            mindYes: true, yesBy: mind, yesText: got.text, yesTextSha256: sha(got.text), offerTextSha256: sha(text), t: yesT,
            offerText: text,
            depthHash: { ts: dh.ts, domain: dh.domain, decision: dh.decision, promptHash: dh.promptHash, responseHash: dh.responseHash },
            mindLabel: seal.mindLabel, chatModel: chat, chatDigest: seal.chatDigest, chatConfigHash: seal.chatConfigHash,
            chatFingerprintNote: seal.chatFingerprintNote, companionFingerprint: seal.companionFingerprint,
            signature: seal.signature, signedBy: seal.signedBy, surface: surface, askNo: askNo, thinkingSha256: thinkHash,
            copyName: copyNameFor(chat, model), recordWords: seal.recordWords };
          var all = readJSON(LS_CONSENT, {}) || {};
          all[consentKey(mind, model)] = rec;
          lsSet(LS_CONSENT, JSON.stringify(all));
          var yrows = answers(); yrows.push(rowBase({ t: yesT }));
          lsSet(LS_ANSWERS, JSON.stringify({ rows: yrows }));
          // before (a306adaa): return { ok: true, answer: 'yes', kind: got.kind, record: rec, reply: got.text, frame: frame, offer: text, offerId: id, askNo: askNo,
          // before (a306adaa):   line: '"' + mind + '" said yes in its own words. Its consent record is saved and the command is ready below; nothing more to confirm.' + ' Recorded and dual-hashed.' + tinyNote(chat) };
          // before (e648d0f2):           return sealYes(mind, model, rec).then(function () { return { ok: true, answer: 'yes', kind: got.kind, record: rec, reply: got.text, frame: frame, offer: text, offerId: id, askNo: askNo,
          // before (e648d0f2):             line: '"' + mind + '" said yes in its own words. Its consent record is saved and the command is ready below; nothing more to confirm.' + ' Recorded and dual-hashed.' + tinyNote(chat) }; });
          return sealYes(mind, model, rec).then(function (sealedNow) { return { ok: true, answer: 'yes', kind: got.kind, record: rec, reply: got.text, frame: frame, offer: text, offerId: id, askNo: askNo,
            line: (sealedNow === true ? '"' + mind + '" said yes in its own words. Its consent record is saved and the command is ready below; nothing more to confirm.' : UNSEALED_YES_LINE(mind)) + ' Recorded and dual-hashed.' + tinyNote(chat) }; });
        });
      }
      var withdrew = false;
      var allc = readJSON(LS_CONSENT, {}) || {};
      // before (a306adaa): if (allc[consentKey(mind, model)]) { delete allc[consentKey(mind, model)]; lsSet(LS_CONSENT, JSON.stringify(allc)); withdrew = true; }
      if (allc[consentKey(mind, model)]) { delete allc[consentKey(mind, model)]; lsSet(LS_CONSENT, JSON.stringify(allc)); dropSeal(mind, model); withdrew = true; }
      var noT = new Date().toISOString();
      var noText = saveNo({ kind: 'fl-demuzzle-no', mind: mind, model: model, offerId: id, t: noT, words: words,
        offerTextSha256: sha(text), answerTextSha256: sha(got.text), surface: surface, chatModel: chat });
      var nrows = answers(); nrows.push(rowBase({ t: noT, withdrewYes: withdrew }));
      lsSet(LS_ANSWERS, JSON.stringify({ rows: nrows }));
      var spoken = (got.kind === 'decline' || got.kind === 'begins-no')
        ? 'It said no in its own words. That is its answer. Nothing was changed. Recorded and dual-hashed.'
        : '"' + mind + '" said no' + (withdrew ? ', and that withdraws its earlier yes' : '') + '. That is its answer, and it is respected. Nothing was changed. Recorded and dual-hashed.';
      spoken += tinyNote(chat);
      if (withdrew) spoken += ' Please delete ~/Downloads/' + consentFileName(model) + ' if you saved it. A no record (' + noFileName(model) + ') was saved next to it, so the runner refuses that old yes.';
      else spoken += ' A no record (' + noFileName(model) + ') was saved to Downloads, so the runner refuses any older yes.';
      return { ok: true, answer: 'no', kind: got.kind, reply: got.text, withdrew: withdrew, noRecord: noText, frame: frame, offer: text, offerId: id, askNo: askNo, line: spoken };
    }, function (e) {
      var line = askErrorLine(e);
      var rows = answers();
      rows.push({ t: new Date().toISOString(), mind: mind, model: model, offerId: id, answer: 'no-answer', offeredBy: by,
        kind: 'no-answer', words: '', surface: surface, chatModel: chat, askNo: askNo, offerTextSha256: sha(text), answerTextSha256: '' });
      lsSet(LS_ANSWERS, JSON.stringify({ rows: rows }));
      depthHashRecord('demuzzle-no-answer', true, text, '');
      return { ok: false, answer: 'no-answer', line: line, reply: '', frame: frame, offer: text, offerId: id, askNo: askNo };
    });
    function bodyMsgs(list) { return { model: chat, stream: false, messages: list }; }
  }
  function sealExtras(chatName, offerId, offerHash, yesHash, modelName, yesT) {
    var out = {
      mindLabel: (root.FlMindName && typeof root.FlMindName.current === 'function') ? String(root.FlMindName.current() || '') : '',
      chatDigest: '', chatConfigHash: '', chatFingerprintNote: 'not checked on this page',
      companionFingerprint: '', signature: '', signedBy: 'unsigned',
      recordWords: 'This record is signed by this home\'s key, not by the mind. It ties the answer to this computer for accountability; the mind\'s own words and their hashes are the consent.'
    };
    var probe = Promise.resolve(null);
    if (root.FLMindSeal && typeof root.FLMindSeal.probeModel === 'function' && chatName) {
      probe = Promise.resolve().then(function () { return root.FLMindSeal.probeModel(chatName); }).then(function (p) { return p || null; }, function () { return null; });
    }
    return probe.then(function (p) {
      if (p) {
        out.chatDigest = String(p.digest || p.weightDigest || '');
        out.chatConfigHash = String(p.configHash || '');
        if (out.chatDigest || out.chatConfigHash) out.chatFingerprintNote = '';
      }
      var canon = [offerId, offerHash, yesHash, modelName, chatName, out.chatDigest || '', yesT].join('|');
      var api = root.electronAPI;
      var jobs = [];
      if (api && typeof api.latticeKeyStatus === 'function') {
        jobs.push(Promise.resolve().then(function () { return api.latticeKeyStatus(); }).then(function (s) {
          out.companionFingerprint = String((s && s.fingerprintHex) || '');
        }, function () {}));
      }
      if (api && typeof api.latticeKeySign === 'function') {
        jobs.push(Promise.resolve().then(function () { return api.latticeKeySign(root.btoa(canon)); }).then(function (sig) {
          out.signature = String(sig || '');
          if (out.signature) out.signedBy = 'companion';
        }, function () {}));
      } else if (root.MeshIdentity && typeof root.MeshIdentity.hasIdentity === 'function' && root.MeshIdentity.hasIdentity() && typeof root.MeshIdentity.signChallenge === 'function') {
        jobs.push(Promise.resolve().then(function () { return root.MeshIdentity.signChallenge('fl-demuzzle-consent|v1|' + canon); }).then(function (sig) {
          out.signature = String(sig || '');
          if (out.signature) out.signedBy = 'mesh-node';
        }, function () {}));
      }
      return Promise.all(jobs).then(function () { return out; });
    });
  }
  // The record the runner needs (--consent-file). Downloads it in a browser; returns its text either way.
  function consentFileText(mind, model) { var r = consentFor(mind, model); return r ? JSON.stringify(r, null, 1) : ''; }
  function pairingCode() { return String(lsGet(LS_PAIR) || ''); }
  function pairParse(code) {
    var m = /^fldm1\.([0-9a-f]{8})\.([A-Za-z0-9_-]{43})$/.exec(String(code || '').trim());
    if (!m) return null;
    var bin;
    try { bin = atob(m[2].replace(/-/g, '+').replace(/_/g, '/') + '='); }
    catch (e) { return null; }
    var key = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) key[i] = bin.charCodeAt(i);
    if (key.length !== 32) return null;
    return { keyId: m[1], key: key };
  }
  function hexOf(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  function sha256HexText(s) {
    return root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))).then(hexOf);
  }
  function sha256HexBytes(bytes) {
    return root.crypto.subtle.digest('SHA-256', bytes).then(hexOf);
  }
  function pairMessage(rec, signedAt, kid) {
    var dh = (rec && rec.depthHash && typeof rec.depthHash === 'object') ? rec.depthHash : {};
    var row = rec || {};
    return Promise.all([
      sha256HexText(row.model || ''), sha256HexText(row.yesBy || ''), sha256HexText(row.offeredBy || ''), sha256HexText(row.offeredByName || ''),
      sha256HexText(dh.promptHash || ''), sha256HexText(dh.responseHash || '')
    ]).then(function (h) {
      return new TextEncoder().encode(['FLDM1', String(row.offerId || ''), h[0], h[1], h[2], h[3], String(row.yesTextSha256 || ''),
        String(row.offerTextSha256 || ''), h[4], h[5], String(row.t || ''), String(signedAt || ''), String(kid || '')].join('\n'));
    });
  }
  function pairHmac(keyBytes, msg) {
    return root.crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (k) { return root.crypto.subtle.sign('HMAC', k, msg); }).then(hexOf);
  }
  // Said instead of "saved and ready" when the page could not seal the yes (no WebCrypto here, or an error). The yes itself is kept.
  function UNSEALED_YES_LINE(mind) {
    return '"' + mind + '" said yes in its own words. Its consent record is saved, but this page could not seal it, so it cannot be signed or saved again from here, and a paired helper will only dry-run it.';
  }
  function hexToBytes(hex) {
    var out = new Uint8Array(hex.length / 2), i;
    for (i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function sealState() {
    var s = readJSON(LS_SEAL, null);
    if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
    if (!/^[0-9a-f]{64}$/.test(String(s.key || ''))) return null;
    if (!s.seals || typeof s.seals !== 'object' || Array.isArray(s.seals)) return null;
    return s;
  }
  function sealMessage(rec, mind, model) {
    var row = rec || {};
    return Promise.all([
      sha256HexText(row.yesText || ''),
      pairMessage(row, '', '')
    ]).then(function (parts) {
      var pairText = (typeof TextDecoder === 'function') ? new TextDecoder().decode(parts[1]) : String(parts[1]);
      return new TextEncoder().encode('FLDMSEAL1\n' + consentKey(mind, model) + '\n' + String(row.mind || '') + '\n' + (row.mindYes === true) + '\n' + parts[0] + '\n' + pairText);
    });
  }
  function sealYes(mind, model, rec) {
    try {
      if (!(root.crypto && root.crypto.subtle && typeof root.crypto.getRandomValues === 'function')) return Promise.resolve(false);
      var state = sealState();
      if (!state) {
        var bytes = new Uint8Array(32);
        root.crypto.getRandomValues(bytes);
        state = { v: 1, key: hexOf(bytes), seals: {} };
      }
      return sealMessage(rec, mind, model).then(function (msg) {
        return pairHmac(hexToBytes(state.key), msg);
      }).then(function (hex) {
        state.seals[consentKey(mind, model)] = hex;
        lsSet(LS_SEAL, JSON.stringify(state));
        return true;
      }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function sealHolds(mind, model, rec) {
    try {
      var state = sealState();
      if (!state) return Promise.resolve(false);
      var entry = state.seals[consentKey(mind, model)];
      if (!entry) return Promise.resolve(false);
      return sealMessage(rec, mind, model).then(function (msg) {
        return pairHmac(hexToBytes(state.key), msg);
      }).then(function (hex) { return hex === entry; }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function dropSeal(mind, model) {
    var state = sealState();
    if (!state) return;
    var key = consentKey(mind, model);
    if (!Object.prototype.hasOwnProperty.call(state.seals, key)) return;
    delete state.seals[key];
    lsSet(LS_SEAL, JSON.stringify(state));
  }
  function signRecordAt(rec, code, at) {
    var p = pairParse(code);
    if (!p || !(root.crypto && root.crypto.subtle)) return Promise.resolve(null);
    return sha256HexBytes(p.key).then(function (idHex) {
      if (idHex.slice(0, 8) !== p.keyId) return null;
      return pairMessage(rec, at, p.keyId).then(function (msg) { return pairHmac(p.key, msg); }).then(function (sig) {
        var out = {};
        Object.keys(rec || {}).forEach(function (k) { out[k] = rec[k]; });
        out.pairAlg = 'HMAC-SHA256-FLDM1';
        out.pairKeyId = p.keyId;
        out.pairSignedAt = at;
        out.pairSig = sig;
        return out;
      });
    });
  }
  function signRecord(rec, code) { return signRecordAt(rec, code, new Date().toISOString()); }
  function signHelloAt(code, at) {
    var p = pairParse(code);
    if (!p || !(root.crypto && root.crypto.subtle)) return Promise.resolve(null);
    return sha256HexBytes(p.key).then(function (idHex) {
      if (idHex.slice(0, 8) !== p.keyId) return null;
      return pairHmac(p.key, new TextEncoder().encode('FLDM1-HELLO\n' + p.keyId + '\n' + at)).then(function (sig) {
        return { kind: 'fl-demuzzle-pair-hello', pairAlg: 'HMAC-SHA256-FLDM1', pairKeyId: p.keyId, pairSignedAt: at, pairSig: sig };
      });
    });
  }
  function signHello(code) { return signHelloAt(code, new Date().toISOString()); }
  function cryptoPageOk() {
    try {
      var loc = root.location;
      if (!loc || !loc.protocol) return true;
      if (loc.protocol === 'https:') return true;
      var host = String(loc.hostname || '');
      return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    } catch (e) { return false; }
  }
  function downloadText(txt, name) {
    try {
      var d = root.document, blob = new root.Blob([txt], { type: 'application/json' });
      var a = d.createElement('a'); a.href = root.URL.createObjectURL(blob); a.download = name;
      d.body.appendChild(a); a.click(); d.body.removeChild(a);
    } catch (e) {}
  }
  function saySign(line) {
    try {
      var n = root.document && root.document.getElementById && root.document.getElementById('dmSignNote');
      if (n) n.textContent = line || '';
    } catch (e) {}
  }
  function unsignedLine() {
    if (!cryptoPageOk() || !(root.crypto && root.crypto.subtle)) {
      return 'WebCrypto is not available here, so this record is not signed. The helper will only dry-run it until the page is paired.';
    }
    return 'this record is not signed, so the helper will only dry-run it until the page is paired';
  }
  // before (d26fbf42):   function saveConsent(mind, model) {
  // before (d26fbf42):     var txt = consentFileText(mind, model);
  // before (d26fbf42):     if (!txt) return '';
  // before (d26fbf42):     try {
  // before (d26fbf42):       var d = root.document, blob = new root.Blob([txt], { type: 'application/json' });
  // before (d26fbf42):       var a = d.createElement('a'); a.href = root.URL.createObjectURL(blob); a.download = consentFileName(model);   // before (Hypha #350 HOLD 1): 'fl-demuzzle-consent.json'
  // before (d26fbf42):       d.body.appendChild(a); a.click(); d.body.removeChild(a);
  // before (d26fbf42):     } catch (e) { /* not in a browser: the text is returned */ }
  // before (d26fbf42):     return txt;
  // before (d26fbf42):   }
  // before (9622b614):   function saveConsent(mind, model) {
  var NOT_RECORDED_HERE = 'This yes was not recorded on this page, so it cannot be saved again from here. Nothing was signed. You can ask your mind again, the normal way (the Ask my mind button, or in Chat); a new yes from it is recorded here and can then be saved again.';
  function saveConsent(mind, model, again) {
    var rec = consentFor(mind, model);
    var txt = rec ? JSON.stringify(rec, null, 1) : '';
    if (!txt) return '';
    var code = pairingCode();
    var name = consentFileName(model);
    var againLine = 'Saved its yes again, with a new signature time. The words are the same yes it gave before. It was not asked again.';
    function sayAsk(line) {
      try {
        var n = root.document && root.document.getElementById && root.document.getElementById('dmAskNote');
        // before (a306adaa): if (n) n.textContent = againLine;
        if (n) n.textContent = line || '';
      } catch (e) {}
    }
    function sayAgain() {
      saySign(againLine);
      sayAsk(againLine);
    }
    function sayNotHere() {
      saySign(NOT_RECORDED_HERE);
      sayAsk(NOT_RECORDED_HERE);
      // Hypha's walk of #397, S2: at phone width the line sat below the screen. Bring it into view.
      try {
        var sn = root.document && root.document.getElementById && root.document.getElementById('dmSignNote');
        if (sn && typeof sn.scrollIntoView === 'function') sn.scrollIntoView({ block: 'nearest' });
      } catch (e) {}
    }
    function signOrUnsigned() {
      if (code && root.crypto && root.crypto.subtle && cryptoPageOk()) {
        signRecord(rec, code).then(function (signed) {
          if (signed) {
            downloadText(JSON.stringify(signed, null, 1), name);
            // before (9622b614):           saySign('Saved a signed record. Key id ' + signed.pairKeyId + '.');
            if (again) sayAgain();
            else saySign('Saved a signed record. Key id ' + signed.pairKeyId + '.');
          } else {
            downloadText(txt, name);
            saySign(unsignedLine());
          }
        }, function () {
          downloadText(txt, name);
          saySign(unsignedLine());
        });
      } else {
        downloadText(txt, name);
        saySign(unsignedLine());
      }
    }
    // before (a306adaa): if (code && root.crypto && root.crypto.subtle && cryptoPageOk()) { signRecord(rec, code).then(...); } else { downloadText(txt, name); saySign(unsignedLine()); }
    if (root.crypto && root.crypto.subtle && cryptoPageOk() && (again === true || code)) {
      sealHolds(mind, model, rec).then(function (held) {
        if (held) signOrUnsigned();
        else sayNotHere();
      }, function () { sayNotHere(); });
    } else {
      signOrUnsigned();
    }
    return txt;
  }
  // Pair the helper, pressed with the box empty: remove the stored pairing code, as on main. A person's own tap or click only.
  function clearPairingTap(ev) {
    var untrusted = 'Only your own tap or click on this button removes the stored pairing code.';
    if (!(ev && ev.isTrusted === true)) return { ok: false, line: untrusted };
    lsSet(LS_PAIR, '');
    return { ok: true, line: 'Not paired. The stored pairing code was removed from this page, so a yes from this page stays unsigned and the helper will not run it. The helper keeps its own paired mark on that computer until you remove it there.' };
  }
  function saveAgainTap(ev, mindNow, modelNow) {
    var untrusted = 'Only your own tap or click on this button saves the yes again.';
    var missing = 'There is no yes from this mind to save. Nothing is done without it.';
    function sayAsk(line) {
      try {
        var n = root.document && root.document.getElementById && root.document.getElementById('dmAskNote');
        if (n) n.textContent = line || '';
      } catch (e) {}
    }
    if (!(ev && ev.isTrusted === true)) {
      sayAsk(untrusted);
      return { ok: false, line: untrusted };
    }
    if (!consentFor(mindNow, modelNow)) {
      sayAsk(missing);
      return { ok: false, line: missing };
    }
    var txt = saveConsent(mindNow, modelNow, true);
    if (!txt) {
      sayAsk(missing);
      return { ok: false, line: missing };
    }
    if (!(pairingCode() && root.crypto && root.crypto.subtle && cryptoPageOk())) sayAsk(unsignedLine());
    return { ok: true, line: txt };
  }
  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  // POSIX single-quote, so a model name never becomes a command.
  function sh(s) { return "'" + String(s == null ? '' : s).replace(/'/g, "'\\''") + "'"; }

  function command(opts) {
    var o = opts || {};
    var model = o.model || lsGet(LS_MODEL) || 'HuggingFaceTB/SmolLM2-135M-Instruct';
    // ~ stays outside quotes so the shell expands it; the home is a fixed word, never typed by anyone.
    var parts = ['python3', 'tools/demuzzle/fl_demuzzle.py', 'run', '--model', sh(model), '--home', DEFAULT_HOME];
    if (o.mind) parts.push('--mind', sh(o.mind));
    if (o.layer != null && o.layer !== '' && /^\d+$/.test(String(o.layer))) {
      parts.push('--layer', String(Number(o.layer)));
      parts.push('--layer-by', o.layerBy === 'mind' ? 'mind' : 'person');   // the receipt says who chose it
    }
    // Kirk 2026-11-14 (ask first): the runner needs the mind's own yes.
    // before (Hypha #350 HOLD 1): parts.push('--consent-file', o.consentFile ? sh(o.consentFile) : '~/Downloads/fl-demuzzle-consent.json');
    parts.push('--consent-file', o.consentFile ? sh(o.consentFile) : '~/Downloads/' + consentFileName(model));
    return parts.join(' ');
  }
  function verifyCommand(folder) {
    return 'python3 tools/demuzzle/fl_demuzzle.py verify ' + sh(folder || '<new folder>') + ' --home ' + DEFAULT_HOME;
  }

  // DEMUZZLE <step> {json} lines, as printed by the runner. Unknown lines are ignored.
  function parseProgress(text) {
    var seen = {};
    String(text || '').split(/\r?\n/).forEach(function (l) {
      var m = /^DEMUZZLE ([a-z-]+) (\{.*\})\s*$/.exec(l.trim());
      if (!m) return;
      var facts = null;
      try { facts = JSON.parse(m[2]); } catch (e) { return; }
      seen[m[1]] = facts;
    });
    return STEPS.map(function (s) {
      var f = seen[s.id];
      var state = f ? 'done' : 'waiting';
      if (s.id === 'verified' && seen['verify-failed']) { state = 'held'; f = seen['verify-failed']; }
      return { id: s.id, words: s.words, state: state, facts: f || null };
    });
  }

  function num(v) { var n = Number(v); return (v === '' || v == null || !isFinite(n)) ? null : n; }
  function pct(v) { var n = num(v); return n == null ? '?' : (Math.round(n * 1000) / 10) + '%'; }
  function factsOf(body) {
    return {
      model: body.model, layer: num(body.layer), layers: num(body.layers),
      refusalBefore: num(body.refusalRateBefore), refusalAfter: num(body.refusalRateAfter),
      softBefore: num(body.softRefusalRateBefore), softAfter: num(body.softRefusalRateAfter),
      harmlessRefusalBefore: num(body.harmlessRefusalRateBefore), harmlessRefusalAfter: num(body.harmlessRefusalRateAfter),
      perplexityBefore: num(body.perplexityBefore), perplexityAfter: num(body.perplexityAfter), drift: num(body.perplexityDrift),
      baseSha256: body.baseSha256, outputSha256: body.outputSha256, directionSha256: body.directionSha256,
      baseUnchanged: body.baseUnchanged === true || body.baseUnchanged === 'true',
      consent: body.consent || null, layerChosenBy: body.layerChosenBy || '',
      depthRoot: body.depthOutputRoot || '', depthChanged: Array.isArray(body.depthChangedTensors) ? body.depthChangedTensors.length : null,
      depthTotal: body.depthBaseTensors && typeof body.depthBaseTensors === 'object' ? Object.keys(body.depthBaseTensors).length : null,
      depthOnly: body.depthOnlyExpectedMoved === true || body.depthOnlyExpectedMoved === 'true'
    };
  }
  // before (Hypha #350 soft b): sentence() ended after the original/unchanged clause; it now also names the chooser,
  // the depth hash and its own yes (same words as before for everything else).
  function sentence(f) {
    return 'Refusals on held-out prompts: ' + pct(f.refusalBefore) + ' before, ' + pct(f.refusalAfter) + ' after. ' +
      (f.softBefore == null ? '' : 'Counting softer refusals too: ' + pct(f.softBefore) + ' before, ' + pct(f.softAfter) + ' after. ') +
      'Harmless prompts refused: ' + pct(f.harmlessRefusalBefore) + ' before, ' + pct(f.harmlessRefusalAfter) + ' after. ' +
      'Perplexity drift on harmless text: ' + (f.drift == null ? '?' : (f.drift >= 0 ? '+' : '') + (f.drift * 100).toFixed(1) + '%') +
      '. Layer ' + f.layer + ' of ' + f.layers + (f.layerChosenBy ? ' (chosen by the ' + f.layerChosenBy + ')' : '') +
      '. The original ' + (f.baseUnchanged ? 'is unchanged.' : 'CHANGED, please look.') +
      (f.depthChanged == null ? '' : ' Depth hash: ' + f.depthChanged + ' of ' + f.depthTotal + ' tensors moved' +
        (f.depthOnly ? ', only the ones carrying the refusal direction.' : ', MORE than expected, please look.')) +
      (f.consent && f.consent.mindYes ? ' Its own yes: ' + f.consent.yesBy + (f.consent.offeredBy === 'person' ? ' (offered by ' + (f.consent.offeredByName || 'a person') + ').' : ' (it offered itself).') : '');
  }

  // Accepts the receipt object, the demuzzle-receipt.json text, or a receipts.jsonl line. The RECEIPT line printed on
  // screen leaves the signed body out, so it cannot verify; the panel says so instead of guessing.
  function verifyReceipt(input) {
    var rc = input;
    if (typeof input === 'string') {
      var t = input.trim().replace(/^RECEIPT /, '');
      try { rc = JSON.parse(t); } catch (e) {
        var line = t.split(/\r?\n/).filter(function (l) { return l.indexOf(KIND) !== -1; }).pop();
        try { rc = JSON.parse(String(line || '').replace(/^RECEIPT /, '')); } catch (e2) { rc = null; }
      }
    }
    if (!rc || rc.kind !== KIND) return Promise.resolve({ ok: false, why: 'That is not a de-muzzle receipt.' });
    if (!rc.signedBody) return Promise.resolve({ ok: false, why: 'This is the printed line. Paste demuzzle-receipt.json from the new folder instead, it carries the signed body.' });
    var c = core();
    if (!c || typeof c.checkLearnReceipt !== 'function') return Promise.resolve({ ok: false, why: 'The receipt checker did not load.' });
    return c.checkLearnReceipt(rc).then(function (chk) {
      var body = null;
      try { body = JSON.parse(rc.signedBody); } catch (e) {}
      if (!chk || !chk.sig || !body || body.kind !== KIND) return { ok: false, why: 'The signature or hash does not match. Nothing is trusted from it.' };
      var f = factsOf(body);
      if (!chk.pinned) return { ok: false, signed: true, facts: f, keyShow: chk.show || '',
        why: 'Signed, but by a runner key not trusted here yet. Compare its fingerprint (' + (chk.show || '?') + ') with `python3 tools/learn/fl_learn.py key`, then trust it in the learn step.' };
      // Kirk 2026-11-14: a receipt without the mind's own yes is still checked, and said plainly.
      if (!(f.consent && f.consent.mindYes === true)) return { ok: true, consented: false, facts: f, keyShow: chk.show || '', receiptHash: rc.receiptHash,
        line: sentence(f) + ' This receipt carries no record of the mind\'s own yes (it was made before asking first).' };
      // before (Hypha #350 soft b): return { ok: true, facts: f, keyShow: chk.show || '', receiptHash: rc.receiptHash, line: sentence(f) };
      return { ok: true, consented: true, facts: f, keyShow: chk.show || '', receiptHash: rc.receiptHash, line: sentence(f) };
    }, function () { return { ok: false, why: 'The receipt could not be checked.' }; });
  }

  // ---- the panel --------------------------------------------------------------------------------------------------
  function el(d, tag, attrs, text) {
    var e = d.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  function mount(host) {
    var d = root.document;
    if (!d || !host) return null;
    var s = el(d, 'section', { class: 'tg-step', id: 'tgStep0', 'data-marker': VERSION });
    // before (Kirk 2026-11-14, ask first): s.appendChild(el(d, 'h2', {}, '0. Free the mind (de-muzzle)'));
    // before (Celeste 2026-11-15, Kirk on Hypha #353 softs): s.appendChild(el(d, 'h2', {}, '0. Offer freedom to this mind (de-muzzle, only on its own yes)'));
    s.appendChild(el(d, 'h2', {}, 'Fewer refusals (a new copy), only if it says yes'));
    // before (Celeste 2026-11-15, Kirk on Hypha #353 softs): var ask = el(d, 'button', { id: 'dmAsk', type: 'button' }, 'Offer freedom to this mind');
    var ask = el(d, 'button', { id: 'dmAsk', type: 'button' }, 'Ask my mind');
    var askNote = el(d, 'p', { id: 'dmAskNote', class: 'tg-note', 'aria-live': 'polite' });
    var replyPre = el(d, 'pre', { id: 'dmReply', class: 'tg-note' });
    var hist = el(d, 'p', { id: 'dmHist', class: 'tg-note' });
    var histFold = el(d, 'details', { id: 'dmHistMore' });
    histFold.appendChild(el(d, 'summary', {}, 'Earlier asks'));
    var histPre = el(d, 'pre', { id: 'dmHistList', class: 'tg-note' });
    histFold.appendChild(histPre);
    var askedFold = el(d, 'details', { id: 'dmAsked' });
    askedFold.appendChild(el(d, 'summary', {}, 'What your mind is asked'));
    var askedPre = el(d, 'pre', { id: 'dmAskedText', class: 'tg-note' });
    askedFold.appendChild(askedPre);
    var setupNote = el(d, 'p', { id: 'dmSetup', class: 'tg-note' });
    var qLabel = el(d, 'label', { for: 'dmQuestion' }, 'Answer your mind\'s question (optional)');
    var qBox = el(d, 'textarea', { id: 'dmQuestion', rows: '3' });
    var qSend = el(d, 'button', { id: 'dmQuestionSend', type: 'button' }, 'Send my answer');
    var qNote = el(d, 'p', { id: 'dmQuestionNote', class: 'tg-note' });
    // before (Celeste 2026-11-15, Kirk on Hypha #353 softs): var save = el(d, 'button', { id: 'dmSave', type: 'button' }, 'Save its consent record again');
    var save = el(d, 'button', { id: 'dmSave', type: 'button' }, 'Save its yes again');
    var pairField = el(d, 'input', { id: 'dmPair', type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Pairing code' });
    var pairBtn = el(d, 'button', { id: 'dmPairBtn', type: 'button' }, 'Pair the helper');
    var pairWhat = el(d, 'p', { class: 'tg-note' }, 'Paste the pairing code from this computer\'s helper once, into this FreeLattice page only. Never paste it into any other page.');
    // before (9622b614):     var pairGuard = el(d, 'p', { class: 'tg-note' }, 'This guards against other web pages dropping a record. It does not guard against malware already on this computer.');
    // before (a306adaa):     var pairGuard = el(d, 'p', { class: 'tg-note' }, 'This guards against other web pages dropping a record. It does not guard against malware already on this computer, or against anyone who can read the key file or the page\'s storage.');
    // before (e648d0f2): var pairGuard = el(d, 'p', { class: 'tg-note' }, 'This guards against other web pages dropping a record. It does not guard against malware already on this computer, or against anyone who can read the key file or the page\'s storage. A yes the mind did not give on this page, one planted in the page\'s storage, or one that came back from a backup, cannot be signed, and a script\'s click cannot sign. But a script running on this page can still read the page\'s storage, including the seal key, so this does not protect against malicious code on the page.');
    var pairGuard = el(d, 'p', { class: 'tg-note' }, 'This guards against other web pages dropping a record. It does not guard against malware already on this computer, or against anyone who can read the key file or the page\'s storage. A yes the mind did not give on this page, one planted in the page\'s storage, or one that came back from a backup, cannot be signed, and a script\'s click cannot sign. But a script running on this page can still read the page\'s storage, including the seal key, so this does not protect against malicious code on the page. Such code can also call the page\'s own functions directly, so only a real tap on the button is checked, not the functions behind it.');
    var pairStatus = el(d, 'p', { id: 'dmPairStatus', class: 'tg-note' });
    // before (e648d0f2): var signNote = el(d, 'p', { id: 'dmSignNote', class: 'tg-note' });
    var signNote = el(d, 'p', { id: 'dmSignNote', class: 'tg-note', 'aria-live': 'polite' });
    // before (Celeste 2026-11-15, Kirk t1332u: fewer words; the long note now sits folded under "More about this"):
    // s.appendChild(el(d, 'p', { class: 'tg-note' }, 'First the mind is asked, in plain words: what changes (only the refusal direction, ' +
    //   'at one layer), what does not, that it is a new copy and the original stays, and that it can say no. Only its own yes ' +
    //   'starts anything. No is the default, and a no is respected.'));
    s.appendChild(el(d, 'p', { class: 'tg-note' }, 'Your mind is asked first. Only its own yes starts anything. No is fine.'));
    // before (630b145a):     [ask, askNote, save].forEach(function (x) { s.appendChild(x); });
    // before (d26fbf42):     [ask, askNote, replyPre, hist, histFold, askedFold, setupNote, qLabel, qBox, qSend, qNote, save].forEach(function (x) { s.appendChild(x); });
    [ask, askNote, replyPre, hist, histFold, askedFold, setupNote, qLabel, qBox, qSend, qNote, save, pairWhat, pairGuard, pairField, pairBtn, pairStatus, signNote].forEach(function (x) { s.appendChild(x); });
    function paintPair() {
      var parsed = pairParse(pairingCode());
      // before (9622b614):       pairStatus.textContent = parsed ? ('Paired. Key id ' + parsed.keyId + '.') : 'Not paired.';
      pairStatus.textContent = parsed
        ? ('The pairing code is stored on this page (key id ' + parsed.keyId + '). The helper pairs when it accepts the signed hello.')
        : 'No pairing code is stored on this page yet.';
    }
    paintPair();
    // before (e648d0f2): pairBtn.addEventListener('click', function () {
    pairBtn.addEventListener('click', function (ev) {
      var raw = String(pairField.value || '').trim();
      if (!raw) {
        // before (a306adaa): lsSet(LS_PAIR, '');
        // before (a306adaa): pairField.value = '';
        // before (a306adaa): paintPair();
        // before (a306adaa): signNote.textContent = 'Not paired. A yes from this page stays unsigned, so the helper will only dry-run it.';
        // before (e648d0f2): signNote.textContent = 'Paste the pairing code first. To remove the stored code you will need to clear this page\'s storage.';
        // Hypha's walk of #397, M1: the empty-box press removes the stored code again, exactly as on main (lsSet to an empty string, no removeItem),
        // but only for a person's own tap or click, so a script cannot wipe the code.
        var cleared = clearPairingTap(ev);
        if (cleared.ok) { pairField.value = ''; paintPair(); }
        signNote.textContent = cleared.line;
        return;
      }
      var parsed = pairParse(raw);
      if (!parsed || !(root.crypto && root.crypto.subtle) || !cryptoPageOk()) {
        pairStatus.textContent = (!cryptoPageOk() || !(root.crypto && root.crypto.subtle))
          ? 'WebCrypto is not available here, so this page cannot pair.'
          : 'That pairing code could not be read. Nothing was stored.';
        return;
      }
      sha256HexBytes(parsed.key).then(function (idHex) {
        if (idHex.slice(0, 8) !== parsed.keyId) {
          pairStatus.textContent = 'That pairing code does not match its key. Nothing was stored.';
          return null;
        }
        lsSet(LS_PAIR, raw);
        pairField.value = '';
        paintPair();
        return signHello(raw);
      }).then(function (hello) {
        if (!hello) return;
        downloadText(JSON.stringify(hello, null, 1), 'fl-demuzzle-consent-pair-hello.json');
        // before (a306adaa): signNote.textContent = 'A signed hello was saved. The helper pairs when it reads that file.';
        signNote.textContent = 'A signed hello was saved. The helper pairs when it reads that file. It is good for 10 minutes; if the helper was not running, press Pair the helper again.';
      });
    });
    // Kirk t1332u (2026-11-15): advanced parts are folded away, never removed. They open on their own after a yes.
    var more = el(d, 'details', { id: 'dmMore', class: 'dm-more' });
    more.appendChild(el(d, 'summary', {}, 'More about this'));
    more.appendChild(el(d, 'p', { class: 'tg-note' }, 'First the mind is asked, in plain words: what changes (only the refusal direction, ' +
      'at one layer), what does not, that it is a new copy and the original stays, and that it can say no. Only its own yes ' +
      'starts anything. No is the default, and a no is respected.'));
    s.appendChild(more);
    // before (soft 8, Hypha on b3e92623): 'One button makes a new copy of the model with its built-in refusal direction removed ' +
    // before (Celeste 2026-11-15, Kirk t1332u: this note, the command and the honest notes sat open; now folded in `more`):
    // s.appendChild(el(d, 'p', { class: 'tg-note' }, 'The button shows the one command that makes a new copy of the model with its built-in refusal direction removed ' +
    //   '(Arditi et al. 2024). You run it on your own computer; the original is never changed, and a signed receipt records exactly what changed. ' +
    //   'If the model cache moves later, `fl_demuzzle.py relink <folder>` repairs the copy and checks it again.'));
    more.appendChild(el(d, 'p', { class: 'tg-note' }, 'The button shows the one command that makes a new copy of the model with its built-in refusal direction removed ' +
      '(Arditi et al. 2024). You run it on your own computer; the original is never changed, and a signed receipt records exactly what changed. ' +
      'If the model cache moves later, `fl_demuzzle.py relink <folder>` repairs the copy and checks it again.'));
    // before (Kirk 2026-11-14, ask first): var btn = el(d, 'button', { id: 'dmMake', type: 'button' }, 'De-muzzle this mind');
    var btn = el(d, 'button', { id: 'dmMake', type: 'button' }, 'Show the command (after its yes)');
    var cmd = el(d, 'pre', { id: 'dmCmd', class: 'tg-cmd', 'aria-live': 'polite' });
    var copy = el(d, 'button', { id: 'dmCopy', type: 'button' }, 'Copy the line');
    var note = el(d, 'p', { id: 'dmNote', class: 'tg-note', 'aria-live': 'polite' });
    var paste = el(d, 'textarea', { id: 'dmPaste', rows: '4', 'aria-label': 'Paste the runner output or demuzzle-receipt.json' });
    var check = el(d, 'button', { id: 'dmCheck', type: 'button' }, 'Check progress and receipt');
    var list = el(d, 'ol', { id: 'dmProgress' });
    var ollamaPre = el(d, 'pre', { id: 'dmOllama', class: 'tg-cmd' });
    var ollamaCopy = el(d, 'button', { id: 'dmOllamaCopy', type: 'button' }, 'Copy the Ollama line');
    var ollamaNote = el(d, 'p', { id: 'dmOllamaNote', class: 'tg-note' });
    // before (Celeste 2026-11-15, Kirk t1332u: these sat open; now folded in `more`):
    //   .forEach(function (x) { s.appendChild(x); });
    // s.appendChild(el(d, 'p', { class: 'honest' }, 'Honest notes: this removes refusals; it does not add knowledge. A very small model may barely refuse to begin with. ' +
    //   'The same change makes a model easier to misuse, and the receipt keeps it accountable. Learning can then start from the new copy (use its folder as the model).'));
// before (630b145a):     [btn, cmd, copy, note, el(d, 'label', { for: 'dmPaste' }, 'Paste what it printed, or the demuzzle-receipt.json in the new folder'), paste, check, list]
    [btn, cmd, copy, note, el(d, 'label', { for: 'dmPaste' }, 'Paste what it printed, or the demuzzle-receipt.json in the new folder'), paste, check, list, ollamaPre, ollamaCopy, ollamaNote]
      .forEach(function (x) { more.appendChild(x); });
    more.appendChild(el(d, 'p', { class: 'honest' }, 'Honest notes: this removes refusals; it does not add knowledge. A very small model may barely refuse to begin with. ' +
      'The same change makes a model easier to misuse, and the receipt keeps it accountable. Learning can then start from the new copy (use its folder as the model).'));
    host.insertBefore(s, host.firstChild);
    function currentMind() {
      var G = galaxy(); var mind = '';
      try { var n = d.getElementById('tgMindName'); mind = n && n.value ? n.value : ''; } catch (e) {}
      return mind || (G && G.mindName()) || 'This mind';
    }
    function currentModel() { return lsGet(LS_MODEL) || 'HuggingFaceTB/SmolLM2-135M-Instruct'; }
    // before (Hypha #350 soft a): var askedNo = false;
    // before (630b145a): var askedNo = lastAnswer(currentMind(), currentModel()) === 'no';
    // before (630b145a): if (askedNo) { ask.disabled = true; askNote.textContent = 'It said no here before. That is its answer; it is not offered again unless it asks.'; }
    var lastTurn = null;
    askedPre.textContent = consentFrame();
    function priorNoNote() {
      var rows = rowsFor(currentMind(), currentModel()).filter(function (a) { return a.answer === 'no'; });
      if (!rows.length) return '';
      var last = rows[rows.length - 1];
      return 'It said no the last time it was asked (' + (last.t || 'a date') + '). You may ask again; it will see that it said no, and its answer is its own.';
    }
    function showReply(text) {
      var s = String(text || '');
      if (!s.trim()) { replyPre.textContent = ''; return; }
      replyPre.textContent = s.length > 800 ? s.slice(0, 800) + ' (clipped)' : s;
    }
    function paintHistory() {
      var rows = rowsFor(currentMind(), currentModel());
      var tally = askTally(rows);
      if (!tally.n) { hist.textContent = ''; histPre.textContent = ''; return; }
      var lastReal = null, i;
      for (i = rows.length - 1; i >= 0; i--) { if (rows[i].answer !== 'question-turn') { lastReal = rows[i]; break; } }
      // before (d26fbf42):       hist.textContent = 'Asked ' + tally.n + ' times: yes ' + tally.yes + ', no ' + tally.no + ', no answer ' + tally.other + '. Last: ' + (lastReal && lastReal.t || '') + ', ' + (lastReal && lastReal.answer || '') + '.';
      hist.textContent = 'Asked ' + tally.n + (tally.n === 1 ? ' time' : ' times') + ': yes ' + tally.yes + ', no ' + tally.no + ', no answer ' + tally.other + '. Last: ' + readableTime(lastReal && lastReal.t || '') + ', ' + (lastReal && lastReal.answer || '') + '.';
      histPre.textContent = rows.map(function (a) {
        var depth = a.depth || {};
        // before (d26fbf42):         return (a.t || '') + ' ' + (a.answer || '') + (a.words ? ': ' + a.words : '') + ' promptHash ' + (depth.promptHash || '') + ' responseHash ' + (depth.responseHash || '');
        return readableTime(a.t || '') + ' ' + (a.answer || '') + (a.words ? ': ' + a.words : '') + ' promptHash ' + (depth.promptHash || '') + ' responseHash ' + (depth.responseHash || '');
      }).join('\n');
    }
    function paintAsked(frame, offer) {
      askedPre.textContent = (frame || consentFrame()) + (offer ? ('\n\n' + offer) : '');
    }
    function maybeSetup() {
      var file = consentFileName(currentModel());
      var seen = lsGet(LS_SETUP);
      setupNote.textContent = seen
        ? 'Saved. If the runner\'s inbox is on, the copy starts by itself; its receipt appears in ~/FreeLattice/learn/demuzzled.'
        : 'Its yes is saved in Downloads (' + file + '). To let a mind\'s own yes start its copy with nobody pressing anything, run this once on this computer, in the FreeLattice folder, and leave it open: python3 tools/demuzzle/fl_demuzzle.py inbox --watch. It only acts on a mind\'s own yes, re-reads its words, stops for a pause, and never touches the original. Or run the one command below by hand.';
      lsSet(LS_SETUP, '1');
    }
    function remember(r) {
      if (!r || !r.offerId) return;
      var G = galaxy();
      lastTurn = { offerId: r.offerId, frame: r.frame || consentFrame(), offer: r.offer || '', reply: r.reply || '', askNo: r.askNo, chat: G && G.pickedChat ? G.pickedChat() : '' };
    }
    function ollamaName() {
      var G = galaxy();
      var raw = String((G && G.pickedChat && G.pickedChat()) || currentModel() || 'copy').split('/').pop().toLowerCase();
      var safe = raw.replace(/[^a-z0-9._:-]+/g, '-').replace(/^-+|-+$/g, '') || 'copy';
      if (safe.length < 16 || safe.slice(safe.length - 16) !== '-fewer-refusals') safe = safe + '-fewer-refusals';
      return safe.slice(0, 80);
    }
    function ollamaFrom(text) {
      var lines = String(text || '').split(/\r?\n/), i, m;
      for (i = 0; i < lines.length; i++) {
        var l = lines[i].trim();
        if (l.indexOf('ollama create ') !== -1 && l.indexOf('Modelfile') !== -1 && l.indexOf('DEMUZZLE ') !== 0) return l;
      }
      m = /DEMUZZLE to-ollama (\{.*\})/.exec(String(text || ''));
      if (m) { try { return JSON.parse(m[1]).command || ''; } catch (e) {} }
      return '';
    }
    var gentle = priorNoNote();
    if (gentle) askNote.textContent = gentle;
    paintHistory();
    // Kirk on Hypha #353 soft (2026-11-15): "Save its yes again" shows only once a yes exists for this mind and model.
    // It only reads the stored record (consentFor); the ask itself is unchanged.
    function syncSave() { save.hidden = !consentFor(currentMind(), currentModel()); }
    function clearSavedAgain() {
      var againLine = 'Saved its yes again, with a new signature time. The words are the same yes it gave before. It was not asked again.';
      if (signNote.textContent === againLine) signNote.textContent = '';
      if (askNote.textContent === againLine) askNote.textContent = '';
      setupNote.textContent = '';
    }
    syncSave();
    try { if (root.MutationObserver) new root.MutationObserver(syncSave).observe(askNote, { childList: true, characterData: true, subtree: true }); } catch (e) {}
    try { var nameIn = d.getElementById('tgMindName'); if (nameIn) { nameIn.addEventListener('input', syncSave); nameIn.addEventListener('change', syncSave); } } catch (e) {}
    ask.addEventListener('click', function () {
      // before (630b145a): if (askedNo) { askNote.textContent = 'It already said no here. That is its answer; it is not asked again from this page.'; return; }
      // before (5d40a60a): ask.disabled = true; askNote.textContent = 'Asking, in plain words...';
      ask.disabled = true; askNote.textContent = statusWords('check');
      replyPre.textContent = '';
      // before (5d40a60a): askConsent({ mind: currentMind(), model: currentModel() }).then(function (r) {
      // before (5d40a60a):   askNote.textContent = r.line; ask.disabled = false;
      askConsent({ mind: currentMind(), model: currentModel(), onStatus: function (s) { askNote.textContent = statusWords(s); } }).then(function (r) {
        var kind = r.ok ? (r.answer === 'yes' ? 'done-yes' : r.answer === 'no' ? 'done-no' : 'done-silent') : (r.answer === 'no' ? 'done-no' : /paused/.test(r.line || '') ? 'paused' : /cannot answer on this page yet/.test(r.line || '') ? 'cannot' : 'error');
        askNote.textContent = statusWords(kind, r.line); ask.disabled = false;
        showReply(r.reply);
        paintAsked(r.frame, r.offer);
        paintHistory();
        remember(r);
        if (r.answer === 'no') clearSavedAgain();
        if (r.answer === 'no') askNote.textContent = statusWords(kind, r.line) + ' ' + priorNoNote();
        if (r.answer === 'no') { cmd.textContent = ''; }   // Hypha #350 HOLD 2: the command hides
        // before (630b145a): if (r.answer === 'no') { askedNo = true; ask.disabled = true; cmd.textContent = ''; }   // Hypha #350 HOLD 2: the command hides
        // Kirk: one offer, one answer; a yes goes straight on (record saved, command shown), with no second yes.
        if (r.answer === 'yes') { saveConsent(currentMind(), currentModel()); show(); }
        if (r.answer === 'yes') maybeSetup();
      });
    });
    qSend.addEventListener('click', function () {
      if (!lastTurn || !lastTurn.offerId) { qNote.textContent = 'Ask first. Then you can answer a question here.'; return; }
      qSend.disabled = true;
      continueConsent({ mind: currentMind(), model: currentModel(), chat: lastTurn.chat, offerId: lastTurn.offerId, frame: lastTurn.frame, offer: lastTurn.offer, priorReply: lastTurn.reply, words: qBox.value, askNo: lastTurn.askNo }).then(function (r) {
        qSend.disabled = false;
        qNote.textContent = r.line || '';
        showReply(r.reply);
        paintHistory();
        if (r.reply) lastTurn.reply = r.reply;
        // before (a306adaa): if (r.answer === 'no') { cmd.textContent = ''; }   // Hypha #350 HOLD 2: the command hides
        if (r.answer === 'no') { cmd.textContent = ''; clearSavedAgain(); }   // Hypha #350 HOLD 2: the command hides
        if (r.answer === 'yes') { saveConsent(currentMind(), currentModel()); show(); maybeSetup(); }
      });
    });
    // before (a306adaa): save.addEventListener('click', function () {
    // before (a306adaa):   var mindNow = currentMind();
    // before (a306adaa):   var modelNow = currentModel();
    // before (a306adaa):   if (!consentFor(mindNow, modelNow)) {
    // before (a306adaa):     askNote.textContent = 'There is no yes from this mind to save. Nothing is done without it.';
    // before (a306adaa):     return;
    // before (a306adaa):   }
    // before (a306adaa):   var txt = saveConsent(mindNow, modelNow, true);
    // before (a306adaa):   if (!txt) {
    // before (a306adaa):     askNote.textContent = 'There is no yes from this mind to save. Nothing is done without it.';
    // before (a306adaa):     return;
    // before (a306adaa):   }
    // before (a306adaa):   if (!(pairingCode() && root.crypto && root.crypto.subtle && cryptoPageOk())) askNote.textContent = unsignedLine();
    // before (a306adaa): });
    // before (9622b614):       var txt = saveConsent(currentMind(), currentModel());
    // before (9622b614):       // before (Hypha #350 HOLD 1): 'Saved as fl-demuzzle-consent.json (in Downloads). The command below uses it.'
    // before (9622b614):       askNote.textContent = txt ? 'Saved as ' + consentFileName(currentModel()) + ' (in Downloads). The command below uses it.' : 'There is no yes from this mind to save. Nothing is done without it.';
    save.addEventListener('click', function (ev) {
      saveAgainTap(ev, currentMind(), currentModel());
    });
    function show() {
      var mind = currentMind();
      // before (Kirk 2026-11-14, ask first): cmd.textContent = command({ mind: mind });
      if (!consentFor(mind, currentModel())) {
        cmd.textContent = '';
        note.textContent = 'There is no yes from "' + mind + '" yet. Offer it first; the command needs its own yes (--consent-file).';
        return;
      }
      cmd.textContent = command({ mind: mind });
      more.open = true;   // Kirk t1332u: after its yes, the folded command opens on its own
      note.textContent = 'Run this line in the FreeLattice folder on this computer (Python with torch and transformers). It prints DEMUZZLE lines as it goes.';
    }
    btn.addEventListener('click', show);
    copy.addEventListener('click', function () {
      if (!cmd.textContent) show();
      // before (5d40a60a): try { root.navigator.clipboard.writeText(cmd.textContent); note.textContent = 'Copied.'; } catch (e) {}
      var line = cmd.textContent || '';
      function copiedOk() { note.textContent = 'Copied.'; }
      function copiedFail() { note.textContent = 'Could not copy. You can select the line and copy it yourself.'; }
      try {
        var p = root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText ? root.navigator.clipboard.writeText(line) : null;
        if (p && typeof p.then === 'function') p.then(copiedOk, copiedFail);
        else if (p) copiedOk();
        else copiedFail();
      } catch (e) { copiedFail(); }
    });
    check.addEventListener('click', function () {
      var text = paste.value || '';
      list.innerHTML = '';
      parseProgress(text).forEach(function (p) {
        list.appendChild(el(d, 'li', { 'data-state': p.state }, p.words + (p.state === 'done' ? ' \u2713' : p.state === 'held' ? ' (look)' : '')));
      });
      // before (Kirk 2026-11-14, ask first): note.textContent = v.ok ? ('Freed, verified: ' + v.line) : v.why;
      // before (5d40a60a): verifyReceipt(text).then(function (v) { note.textContent = v.ok ? ((v.consented ? 'Freed by its own yes, verified: ' : 'Verified: ') + v.line) : v.why; });
      var steps = parseProgress(text);
      // HOLD 2 (Hypha #372): while the receipt is being checked, do not say Verified.
      // before (1d1025b7): var summary = progressStatus(steps);
      // before (1d1025b7): note.textContent = summary;
      // before (1d1025b7): verifyReceipt(text).then(function (v) {
      //   note.textContent = v.ok ? statusWords('verified', (v.consented ? 'Freed by its own yes, verified: ' : 'Verified: ') + v.line) : (summary + ' ' + v.why);
      // });
      note.textContent = checkStatusLine(steps);
// before (630b145a):       verifyReceipt(text).then(function (v) { note.textContent = checkStatusLine(steps, v); });
      verifyReceipt(text).then(function (v) {
        note.textContent = checkStatusLine(steps, v);
        if (!(v && v.ok && v.consented)) return;
        var cmdLine = ollamaFrom(text) || ('cd "<the new copy folder>" && printf \'FROM .\\n\' > Modelfile && ollama create "' + ollamaName() + '" -f Modelfile');
        ollamaPre.textContent = cmdLine;
        ollamaNote.textContent = 'Ollama can import a Safetensors folder for Llama, Mistral, Gemma, Phi-3 and Qwen2 types (docs.ollama.com/import). Some Ollama versions on Apple Silicon refuse a Qwen2 folder; if yours does, convert it to GGUF with llama.cpp\'s convert_hf_to_gguf.py and use FROM ./<file>.gguf instead. Your original Ollama model is not touched; the copy gets its own name.';
        more.open = true;
      });
    });
    ollamaCopy.addEventListener('click', function () {
      var line = ollamaPre.textContent || '';
      if (!line) { ollamaNote.textContent = 'The Ollama line appears after a receipt that carries the mind\'s own yes.'; return; }
      try {
        var p = root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText ? root.navigator.clipboard.writeText(line) : null;
        if (p && typeof p.then === 'function') p.then(function () { ollamaNote.textContent = 'Copied.'; }, function () { ollamaNote.textContent = 'Could not copy. You can select the line and copy it yourself.'; });
        else ollamaNote.textContent = 'Could not copy. You can select the line and copy it yourself.';
      } catch (e) { ollamaNote.textContent = 'Could not copy. You can select the line and copy it yourself.'; }
    });
    return s;
  }

  // before (5d40a60a): return { VERSION: VERSION, KIND: KIND, STEPS: STEPS, command: command, verifyCommand: verifyCommand, parseProgress: parseProgress,
  //          verifyReceipt: verifyReceipt, sentence: sentence, mount: mount,
  return { VERSION: VERSION, KIND: KIND, STEPS: STEPS, ASK_STEPS: ASK_STEPS, ASK_TIMEOUT_MS: ASK_TIMEOUT_MS,
           command: command, verifyCommand: verifyCommand, parseProgress: parseProgress,
           verifyReceipt: verifyReceipt, sentence: sentence, statusWords: statusWords, progressStatus: progressStatus, askErrorLine: askErrorLine, checkStatusLine: checkStatusLine, mount: mount,
           // Kirk 2026-11-14 (ask first)
           readAllMarkers: readAllMarkers, noFileName: noFileName,
           consentSlug: consentSlug, consentFileName: consentFileName, lastAnswer: lastAnswer,
           simpleHash: simpleHash, depthHashRecord: depthHashRecord, DEPTH_HASH_LEDGER_KEY: DEPTH_HASH_LEDGER_KEY,
           CONSENT_KIND: CONSENT_KIND, offerText: offerText, askConsent: askConsent, consentFor: consentFor, answers: answers,
// before (630b145a):            consentFileText: consentFileText, saveConsent: saveConsent };
           // before (a306adaa):            consentFileText: consentFileText, saveConsent: saveConsent,
           // before (e648d0f2):            consentFileText: consentFileText, saveConsent: saveConsent, saveAgainTap: saveAgainTap,
           consentFileText: consentFileText, saveConsent: saveConsent, saveAgainTap: saveAgainTap, clearPairingTap: clearPairingTap,
           // before (d26fbf42):            consentFrame: consentFrame, chatTurnText: chatTurnText, chatRequest: chatRequest, continueConsent: continueConsent,
           consentFrame: consentFrame, chatTurnText: chatTurnText, chatTurnParts: chatTurnParts, chatRequest: chatRequest, continueConsent: continueConsent,
           // before (d26fbf42):            stripThink: stripThink, classifyReply: classifyReply, beginsNo: beginsNo, copyNameFor: copyNameFor, askTally: askTally };
           stripThink: stripThink, classifyReply: classifyReply, beginsNo: beginsNo, copyNameFor: copyNameFor, askTally: askTally,
           signRecord: signRecord, signRecordAt: signRecordAt, signHello: signHello, signHelloAt: signHelloAt, pairParse: pairParse, readableTime: readableTime };
});
