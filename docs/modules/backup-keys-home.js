/* backup-keys-home.js — v-backup-keys-home (Layer, never delete). 21 November 2026.

   Save Vault (FlBackup in app.html) used to write every localStorage value into the backup file,
   so saved keys and tokens such as fl_api_key or fl_github_token travelled in the clear. This module
   layers on top of it without changing app.html:

   - New backups: FlBackup builds its file exactly as before. Just before the file is made, this
     module reads it, takes out keys and passwords (the same rules as the garden move kit: only real
     key values count, provider names and fl_tokenLimit are not secrets), hides any copy of a saved key
     found in records or settings, checks the result, and only then lets the file be made. If the check
     fails, no file is made and the page says so. The file says keys stayed home
     (_meta.keys_kept_home), and the page says to enter them again on the new device.
   - Older backups that carry keys in the clear still restore exactly as before (nothing becomes
     unreadable). The page says plainly that the file carried keys in the clear and gently offers to
     save a safe backup now. Backups that kept keys home restore with a gentle note to enter keys again.

   Loaded by soul-ceremony.js. It uses the pack module's rules (FLGardenMoveKit._internal), loading
   modules/garden-move-kit.js when it is not on the page yet. It never sends anything anywhere and
   never clears storage.

   Hypha softs on #368 (v-backup-keys-home softs, after ef550fbf): an sk- value needs an unbroken run of
   16+ letters and digits; a key used as a record id refuses the file and names the place (records are
   never collapsed); more key shapes (AKIA, three-part eyJ tokens, sk_ hex, a base64-wrapped key, a long
   mixed key right after words like "key" or "token", and a plain field named "key"); and the words say
   what is covered instead of "never". */
(function (root) {
  'use strict';

  var VERSION = 'v-backup-keys-home';
  var NOTE_KEY = 'fl_backup_keys_note';          // a small note for after the reload: kind, time, key names (never values)
  var RESTORE_NOTE_KEY = 'fl_backup_restore_note';   // after the reload: how many chats did not come home, and why (never content)
  // before (ef550fbf): var KEPT_HOME_NOTE = 'Keys and passwords stayed on the device that made this backup. Enter them again on the new device.';
  var KEPT_HOME_NOTE = 'Saved keys and passwords stayed on the device that made this backup. Enter them again on the new device.';
  // Sealed with a device's own unlock key: never readable on another device, so never "in the clear".
  var SEALED_RULE = /_enc$/;
  var SEALED_KEYS = ['fl_ghSyncToken'];
  var UNSAFE = ['__proto__', 'constructor', 'prototype'];
  var KEPT = '[kept on this device]';             // the same words the pack module uses (FLGardenMoveKit._internal.KEPT_LINE)

  function own(o, k) { return o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k); }
  function ownKeys(o) { return (o && typeof o === 'object') ? Object.keys(o).filter(function (k) { return UNSAFE.indexOf(k) === -1; }) : []; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // ── The pack module's rules ──
  var kitWait = null;
  // Hypha walk of #368 (649d5cce): every rule this module uses is checked, so a stale copy of the pack
  // module (an older cached file) fails closed with plain words instead of "K.huntable is not a function".
  var KIT_FUNCTIONS = ['isSecretName', 'huntable', 'hideSecretLeaves', 'secretFieldValue', 'containsSecret', 'countSecretFields'];
  function kitRules() {
    var K = root.FLGardenMoveKit && root.FLGardenMoveKit._internal;
    // before (649d5cce): return K && typeof K.isSecretName === 'function' && typeof K.hideSecretLeaves === 'function' ? K : null;
    if (!K || K.KEPT_LINE !== KEPT) return null;
    for (var i = 0; i < KIT_FUNCTIONS.length; i++) if (typeof K[KIT_FUNCTIONS[i]] !== 'function') return null;
    return K;
  }
  function ensureKit() {
    if (kitRules()) return Promise.resolve(kitRules());
    if (kitWait) return kitWait;
    kitWait = new Promise(function (resolve) {
      var doc = root.document;
      if (!doc) { resolve(null); return; }
      var s = doc.createElement('script');
      s.src = 'modules/garden-move-kit.js';
      s.async = true;
      s.onload = function () { resolve(kitRules()); };
      s.onerror = function () { kitWait = null; resolve(null); };
      doc.head.appendChild(s);
    });
    return kitWait;
  }

  // ── Key shapes (Hypha walk of #368, H1) ──
  // A key pasted into a chat is often not stored in the clear on this device (saved keys are sealed), so
  // it cannot be found by value. Values shaped like well-known keys are hidden too: a known prefix, then
  // a long run of key characters, on word edges, with both letters and digits. Lengths are bounded so
  // ordinary words and numbers are never cut.
  var KEY_SHAPE_PARTS = [
    // before (ef550fbf): 'sk-[A-Za-z0-9_-]{20,250}', '(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,120}',
    // Soft 1: an sk- value needs an unbroken run of 16+ letters and digits, so slugs such as
    // "sk-2024-annual-report-final-v2-draft" are never cut.
    'sk-(?=[A-Za-z0-9_-]*[A-Za-z0-9]{16})[A-Za-z0-9_-]{20,250}', '(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,120}',
    'gh[pousr]_[A-Za-z0-9]{30,100}', 'github_pat_[A-Za-z0-9_]{30,120}',
    'hf_[A-Za-z0-9]{30,60}', 'gsk_[A-Za-z0-9]{30,80}', 'xai-[A-Za-z0-9]{30,120}',
    'AIza[0-9A-Za-z_-]{35}', 'ya29\\.[0-9A-Za-z_-]{20,400}', 'xox[abprs]-[A-Za-z0-9-]{10,200}',
    'glpat-[A-Za-z0-9_-]{20,60}', 'r8_[A-Za-z0-9]{30,60}', 'pplx-[A-Za-z0-9]{30,80}', 'nvapi-[A-Za-z0-9_-]{30,90}',
    '[0-9]{8,10}:AA[A-Za-z0-9_-]{30,40}',
    // Soft 3: access key ids, three-part eyJ tokens and sk_ followed by hex.
    '(?:AKIA|ASIA)[0-9A-Z]{16}', 'eyJ[A-Za-z0-9_-]{8,2000}\\.eyJ[A-Za-z0-9_-]{8,4000}\\.[A-Za-z0-9_-]{16,1000}', 'sk_[0-9a-f]{32,80}'
  ];
  function keyShapeRe() { return new RegExp('(^|[^A-Za-z0-9_-])(' + KEY_SHAPE_PARTS.join('|') + ')(?![A-Za-z0-9_-])', 'g'); }
  // before (ef550fbf): function realShape(m) { return /[0-9]/.test(m) && /[A-Za-z]/.test(m); }
  // Soft 5: letters and digits are looked for after a short prefix such as "sk-", so the prefix alone
  // never makes a run of digits look like a key.
  function realShape(m) {
    var body = m.replace(/^[A-Za-z]{2,6}[-_]/, '');
    return /[0-9]/.test(body) && /[A-Za-z]/.test(body);
  }
  // Soft 3: a long key with no prefix is caught only right after words that name it ("my key is …",
  // "token: …", "Bearer …") and only when it mixes capitals, small letters and digits, so hashes, ids
  // and commit names (one case of hex) are never cut.
  function contextRe() {
    return /(^|[^A-Za-z0-9])((?:api[ _-]?key|apikey|key|token|secret|password|passwd|bearer)["']?\s{0,3}(?:[:=]|is)?\s{0,3}["']?)([A-Za-z0-9]{32,64})(?![A-Za-z0-9_+\/=.-])/gi;
  }
  function mixedKey(v) { return /[a-z]/.test(v) && /[A-Z]/.test(v) && /[0-9]/.test(v); }
  // Soft 3: a key wrapped in base64 is caught by reading the base64 (here, nothing sent anywhere): only a
  // run whose decoded text holds a key shape is hidden, so base64 clay, hashes and ids stay as they are.
  function b64Re() { return /(^|[^A-Za-z0-9+\/=_-])([A-Za-z0-9+\/]{28,8192}={0,2})(?![A-Za-z0-9+\/=_-])/g; }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function b64Text(t) {
    var s = t.replace(/=+$/, '');
    if (s.length % 4 === 1) return null;
    var out = '', bits = 0, acc = 0;
    for (var i = 0; i < s.length; i++) {
      var c = B64.indexOf(s.charAt(i));
      if (c < 0) return null;
      acc = (acc << 6) | c; bits += 6;
      if (bits >= 8) { bits -= 8; out += String.fromCharCode((acc >> bits) & 255); }
    }
    return out;
  }
  function plainShape(str) {
    var re = keyShapeRe(), m;
    while ((m = re.exec(str))) { if (realShape(m[2])) return true; }
    var cr = contextRe();
    // before (f0823316): while ((m = cr.exec(str))) { if (mixedKey(m[3])) return true; }
    while ((m = cr.exec(str))) { if (mixedKey(m[3]) && !innocentId(m[3])) return true; }
    return false;
  }
  function wrapsKey(run) { var d = b64Text(run); return !!d && plainShape(d); }
  function hideKeyShapes(str, counter) {
    if (typeof str !== 'string' || str.length < 16) return str;
    // before (ef550fbf): return str.replace(keyShapeRe(), function (m, edge, key) {
    // before (ef550fbf):   if (!realShape(key)) return m;
    // before (ef550fbf):   counter.n += 1;
    // before (ef550fbf):   return edge + KEPT;
    // before (ef550fbf): });
    var out = str.replace(keyShapeRe(), function (m, edge, key) {
      if (!realShape(key)) return m;
      counter.n += 1;
      return edge + KEPT;
    });
    out = out.replace(contextRe(), function (m, edge, words, key) {
      // before (f0823316): if (!mixedKey(key)) return m;
      if (!mixedKey(key) || innocentId(key)) return m;
      counter.n += 1;
      return edge + words + KEPT;
    });
    return out.replace(b64Re(), function (m, edge, run) {
      if (!wrapsKey(run)) return m;
      counter.n += 1;
      return edge + KEPT;
    });
  }
  function hasKeyShape(str) {
    if (typeof str !== 'string') return false;
    // before (ef550fbf): var re = keyShapeRe(), m;
    // before (ef550fbf): while ((m = re.exec(str))) { if (realShape(m[2])) return true; }
    // before (ef550fbf): return false;
    if (plainShape(str)) return true;
    var br = b64Re(), m;
    while ((m = br.exec(str))) { if (wrapsKey(m[2])) return true; }
    return false;
  }
  function hideString(v, K, values, counts) {
    var out = values.length ? K.hideSecretLeaves(v, values, counts.hidden) : v;
    return hideKeyShapes(out, counts.shapes);
  }

  // ── Structured walk over records: a field named like a key with a key-like value is blanked,
  //    then any copy of a saved key in a string is hidden. Numbers and names are never touched. ──
  function walk(v, K, values, counts, depth) {
    depth = depth || 0;
    // before (649d5cce): if (typeof v === 'string') return values.length ? K.hideSecretLeaves(v, values, counts.hidden) : v;
    if (typeof v === 'string') return hideString(v, K, values, counts);
    if (!v || typeof v !== 'object' || depth > 64) return v;
    if (Array.isArray(v)) return v.map(function (x) { return walk(x, K, values, counts, depth + 1); });
    var o = {};
    ownKeys(v).forEach(function (k) {
      if (K.secretFieldValue(k, v[k])) { o[k] = K.KEPT_LINE; counts.fields.n += 1; return; }
      // Soft 3: a field named plainly "key" holding one long word of letters and digits is a key too
      // (a record's own id is never touched: see walkRecord).
      if (plainKeyField(k, v[k])) { o[k] = K.KEPT_LINE; counts.fields.n += 1; return; }
      if (namedKeyField(k, v[k])) { o[k] = K.KEPT_LINE; counts.fields.n += 1; return; }
      o[k] = walk(v[k], K, values, counts, depth + 1);
    });
    return o;
  }
  // before (6b5c4046): function plainKeyField(k, v) {
  // before (6b5c4046):   return /^key$/i.test(k) && typeof v === 'string' && v.length >= 12 && v.length <= 512 && !/\s/.test(v) &&
  // before (6b5c4046):     /[0-9]/.test(v) && /[A-Za-z]/.test(v) && v.indexOf(KEPT) === -1;
  // before (6b5c4046): }
  // Hypha HOLD 2 on #369: only a real key shape counts. 20+ characters of letters, digits, "_" and "-"
  // mixing capitals, small letters and digits. Hex hashes, UUIDs, times, and anything with ":", "." or
  // other characters (such as a psi id) are never touched, so share-door receipt keys and ids survive.
  function innocentId(v) {
    return /^[0-9a-fA-F]{1,64}$/.test(v) || /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(v) ||
      /^\d{4}-\d{2}-\d{2}/.test(v) || !/^[A-Za-z0-9_-]+$/.test(v);
  }
  function plainKeyField(k, v) {
    // Like soft 1, an unbroken run of 16+ letters and digits is needed, so "Session-2024-11-21-Notes" stays.
    return /^key$/i.test(k) && typeof v === 'string' && v.length >= 20 && v.length <= 512 && !innocentId(v) &&
      /[A-Za-z0-9]{16}/.test(v) && /[0-9]/.test(v) && /[a-z]/.test(v) && /[A-Z]/.test(v) && v.indexOf(KEPT) === -1;
  }
  // Hypha soft on #369: a value that reads as a key only with its field name ("cache_key": "Ab3…") is
  // hidden where it is, the same way the file's own check reads it, so the check never refuses blindly.
  function namedKeyField(k, v) {
    return typeof v === 'string' && v.indexOf(KEPT) === -1 && !innocentId(v) && !hasKeyShape(v) && hasKeyShape(k + ': ' + v);
  }

  // Soft 2: a record's id is never rewritten. Two records whose ids were both hidden would become one on
  // restore, so a key used as an id refuses the file and the place is named instead. The id field is the
  // store's own keyPath when this device can read it, otherwise "id" and "key".
  function idFields(keyPaths, dbName, st) {
    var d = keyPaths && own(keyPaths, dbName) ? keyPaths[dbName] : null;
    if (!d || !own(d, st)) return ['id', 'key'];
    var kp = d[st];
    if (typeof kp === 'string') return kp ? [kp.split('.')[0]] : [];
    if (Array.isArray(kp)) return kp.map(function (x) { return String(x).split('.')[0]; });
    return [];
  }
  function idHoldsKey(k, v, K, values) {
    var t = typeof v === 'string' ? v : (v && typeof v === 'object' ? JSON.stringify(v) : '');
    if (!t) return false;
    // Read with its field name too, as the file's own check does ("key": "…").
    return hasKeyShape(t) || hasKeyShape(k + ': ' + t) || values.some(function (sv) { return K.containsSecret(t, sv); });
  }
  function walkRecord(r, ids, K, values, counts, where, idPlaces) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return walk(r, K, values, counts, 1);
    var o = {};
    ownKeys(r).forEach(function (k) {
      if (ids.indexOf(k) !== -1) {
        o[k] = r[k];
        if (idHoldsKey(k, r[k], K, values) && idPlaces.length < 5) idPlaces.push(where + ' (a key used as a record id)');
        return;
      }
      var one = {}; one[k] = r[k];
      o[k] = walk(one, K, values, counts, 1)[k];
    });
    return o;
  }
  function walkDb(db, K, values, counts, keyPaths, idPlaces) {
    if (!db || typeof db !== 'object' || Array.isArray(db) || !db.stores || typeof db.stores !== 'object') return walk(db, K, values, counts, 0);
    var o = {};
    ownKeys(db).forEach(function (k) {
      if (k !== 'stores') { o[k] = walk(db[k], K, values, counts, 1); return; }
      var outStores = {};
      ownKeys(db.stores).forEach(function (st) {
        var rows = db.stores[st];
        var ids = idFields(keyPaths, db.name, st);
        outStores[st] = Array.isArray(rows) ? rows.map(function (r, i) {
          return walkRecord(r, ids, K, values, counts, String(db.name || 'a database') + ' \u203a ' + st + ' \u203a item ' + (i + 1), idPlaces);
        }) : walk(rows, K, values, counts, 2);
      });
      o[k] = outStores;
    });
    return o;
  }
  // A settings value may itself be JSON with key fields inside (a companion, a tool setting).
  function walkSetting(str, K, values, counts) {
    if (typeof str !== 'string') return str;
    var t = str.trim();
    if (t.charAt(0) === '{' || t.charAt(0) === '[') {
      try {
        var parsed = JSON.parse(t);
        // before (649d5cce): var before = counts.fields.n + counts.hidden.n;
        var before = counts.fields.n + counts.hidden.n + counts.shapes.n;
        var out = walk(parsed, K, values, counts, 0);
        // before (649d5cce): if (counts.fields.n + counts.hidden.n !== before) return JSON.stringify(out);
        if (counts.fields.n + counts.hidden.n + counts.shapes.n !== before) return JSON.stringify(out);
        return str;
      } catch (e) { /* not JSON: a plain string */ }
    }
    // before (649d5cce): return values.length ? K.hideSecretLeaves(str, values, counts.hidden) : str;
    return hideString(str, K, values, counts);
  }

  // Where is a key written as a name (an object key)? Only the place is named, never the name itself.
  function keyNamePlaces(v, K, values, path, out, depth) {
    depth = depth || 0;
    if (!v || typeof v !== 'object' || depth > 64 || out.length >= 5) return out;
    var arr = Array.isArray(v);
    Object.keys(v).forEach(function (k) {
      if (out.length >= 5) return;
      var bad = !arr && (hasKeyShape(k) || values.some(function (sv) { return K.containsSecret(k, sv); }));
      if (bad) out.push(path.join(' \u203a ') + ' (a key used as a name)');
      var label = arr ? 'item ' + (Number(k) + 1) : (bad ? '\u2026' : k);
      var child = v[k];
      if (typeof child === 'string' && /^\s*[{[]/.test(child)) { try { child = JSON.parse(child); } catch (e) { /* plain text */ } }
      keyNamePlaces(child, K, values, path.concat([label]), out, depth + 1);
    });
    return out;
  }

  // Where is a value still shaped like a key (alone, or read with its field name)? Only places are named.
  // It looks deeper than the walk (which stops at 64 levels), so whatever the walk could not reach is named.
  function placeName(path) { return (path.length > 6 ? path.slice(0, 3).concat(['\u2026'], path.slice(-2)) : path).join(' \u203a '); }
  function leftPlaces(v, path, out, depth) {
    if (!v || typeof v !== 'object' || depth > 200 || out.length >= 5) return out;
    var arr = Array.isArray(v);
    Object.keys(v).forEach(function (k) {
      if (out.length >= 5) return;
      var label = arr ? 'item ' + (Number(k) + 1) : k;
      var child = v[k];
      if (typeof child === 'string' && /^\s*[{[]/.test(child)) { try { child = JSON.parse(child); } catch (e) { /* plain text */ } }
      if (typeof child === 'string') {
        if (hasKeyShape(child) || (!arr && hasKeyShape(k + ': ' + child))) out.push(placeName(path.concat([label])));
        return;
      }
      leftPlaces(child, path.concat([label]), out, depth + 1);
    });
    return out;
  }

  // Take keys out of a backup object. liveSecrets: key values this device holds that may not be in the
  // file (the unlock key is never in it), so a copy of them inside a record is hidden too.
  // before (ef550fbf): function redact(backup, K, liveSecrets) {
  function redact(backup, K, liveSecrets, keyPaths) {
    var values = [];
    var names = [];
    var ls = (backup && backup.localStorage && typeof backup.localStorage === 'object') ? backup.localStorage : {};
    var outLs = {};
    ownKeys(ls).forEach(function (k) {
      var v = ls[k];
      // before (5d40a60a): if (k === NOTE_KEY) return;
      if (k === NOTE_KEY || k === RESTORE_NOTE_KEY) return;
      if (K.isSecretName(k)) {
        names.push(k);
        if (typeof v === 'string' && K.huntable(k, v)) values.push(v.trim());
        return;
      }
      outLs[k] = v;
    });
    (liveSecrets || []).forEach(function (v) { if (typeof v === 'string' && v.trim() && values.indexOf(v.trim()) === -1) values.push(v.trim()); });
    // before (649d5cce): var counts = { hidden: { n: 0 }, fields: { n: 0 } };
    var counts = { hidden: { n: 0 }, fields: { n: 0 }, shapes: { n: 0 } };
    ownKeys(outLs).forEach(function (k) { outLs[k] = walkSetting(outLs[k], K, values, counts); });
    // before (ef550fbf): var idb = Array.isArray(backup.indexedDB) ? backup.indexedDB.map(function (db) { return walk(db, K, values, counts, 0); }) : backup.indexedDB;
    var idPlaces = [];
    var idb = Array.isArray(backup.indexedDB) ? backup.indexedDB.map(function (db) { return walkDb(db, K, values, counts, keyPaths, idPlaces); }) : backup.indexedDB;
    var meta = {};
    ownKeys(backup._meta || {}).forEach(function (k) { meta[k] = backup._meta[k]; });
    meta.keys_kept_home = true;
    meta.keys_note = KEPT_HOME_NOTE;
    meta.keys_left_out = names.length;
    // before (649d5cce): meta.keys_hidden_in_records = counts.hidden.n + counts.fields.n;
    meta.keys_hidden_in_records = counts.hidden.n + counts.fields.n + counts.shapes.n;
    meta.keys_layer = VERSION;
    var out = {};
    ownKeys(backup).forEach(function (k) { out[k] = backup[k]; });
    out._meta = meta; out.localStorage = outLs; if (own(backup, 'indexedDB')) out.indexedDB = idb;
    var text = JSON.stringify(out, null, 2);
    var problems = [];
    values.forEach(function (v) { if (K.containsSecret(text, v)) problems.push('a saved key is still in the file'); });
    ownKeys(outLs).forEach(function (k) { if (K.isSecretName(k)) problems.push('a key setting is still in the file'); });
    if (Array.isArray(out.indexedDB) && K.countSecretFields(out.indexedDB, 0) > 0) problems.push('a key field is still in the file');
    if (hasKeyShape(text)) problems.push('a key-shaped value is still in the file');
    if (idPlaces.length) problems.unshift('a key is used as a record id');
    var namePlaces = [];
    keyNamePlaces(outLs, K, values, ['your settings'], namePlaces, 0);
    (Array.isArray(out.indexedDB) ? out.indexedDB : []).forEach(function (db) {
      var sts = db && db.stores && typeof db.stores === 'object' ? db.stores : {};
      ownKeys(sts).forEach(function (st) { keyNamePlaces(sts[st], K, values, [String(db.name || 'a database'), st], namePlaces, 0); });
    });
    if (namePlaces.length && !idPlaces.length) problems.unshift('a key is used as a name');
    // before (ef550fbf): var places = [];
    var places = idPlaces.slice();
    // before (6b5c4046): if (problems.length) {
    // before (6b5c4046):   keyNamePlaces(outLs, K, values, ['your settings'], places, 0);
    // before (6b5c4046):   (Array.isArray(out.indexedDB) ? out.indexedDB : []).forEach(function (db) {
    // before (6b5c4046):     var stores = db && db.stores && typeof db.stores === 'object' ? db.stores : {};
    // before (6b5c4046):     ownKeys(stores).forEach(function (st) { keyNamePlaces(stores[st], K, values, [String(db.name || 'a database'), st], places, 0); });
    // before (6b5c4046):   });
    // before (6b5c4046): }
    if (problems.length) {
      namePlaces.forEach(function (x) { if (places.length < 5) places.push(x); });
      // Anything else still shaped like a key is named too (never the value itself).
      if (!places.length) {
        leftPlaces(outLs, ['your settings'], places, 0);
        (Array.isArray(out.indexedDB) ? out.indexedDB : []).forEach(function (db) {
          var sts = db && db.stores && typeof db.stores === 'object' ? db.stores : {};
          ownKeys(sts).forEach(function (st) { leftPlaces(sts[st], [String(db.name || 'a database'), st], places, 0); });
        });
      }
    }
    // before (649d5cce): return { ok: problems.length === 0, problems: problems, backup: out, text: text, names: names, hidden: counts.hidden.n + counts.fields.n };
    return { ok: problems.length === 0, problems: problems, places: places, backup: out, text: text, names: names,
      hidden: counts.hidden.n + counts.fields.n + counts.shapes.n };
  }

  // What an older backup holds, read before it is restored (nothing here writes).
  function inspect(backup, K) {
    var res = { isBackup: false, keptHome: false, clearNames: [], clearFields: 0 };
    if (!backup || !backup._meta || backup._meta.type !== 'freelattice-backup') return res;
    res.isBackup = true;
    res.keptHome = backup._meta.keys_kept_home === true;
    var ls = (backup.localStorage && typeof backup.localStorage === 'object') ? backup.localStorage : {};
    ownKeys(ls).forEach(function (k) {
      var v = ls[k];
      if (!K.isSecretName(k) || SEALED_RULE.test(k) || SEALED_KEYS.indexOf(k) !== -1) return;
      if (typeof v === 'string' && (K.huntable(k, v) || K.secretFieldValue(k, v))) res.clearNames.push(k);
    });
    if (Array.isArray(backup.indexedDB)) res.clearFields = K.countSecretFields(backup.indexedDB, 0);
    // H1: a pasted key (shaped like a well-known key) anywhere else in the file counts too.
    var rest = {};
    ownKeys(ls).forEach(function (k) { if (res.clearNames.indexOf(k) === -1) rest[k] = ls[k]; });
    var shapes = { n: 0 };
    try { hideKeyShapes(JSON.stringify([rest, backup.indexedDB || null]), shapes); } catch (e) { shapes.n = 0; }
    res.clearShapes = shapes.n;
    // before (649d5cce): res.carriedClear = res.clearNames.length > 0 || res.clearFields > 0;
    res.carriedClear = res.clearNames.length > 0 || res.clearFields > 0 || res.clearShapes > 0;
    return res;
  }

  // ── Restore never lets "[kept on this device]" replace a real value (Hypha walk of #368, H2) ──
  // A string holding the placeholder (a key field, "Bearer [kept on this device]", a chat line with a
  // hidden key) keeps what this device already has at the same place, when this device's value fits the
  // same words around the placeholder. Where this device has nothing there (a new device), the file's
  // value is written as before.
  function fits(template, dev) {
    if (typeof dev !== 'string' || dev === template || dev.indexOf(KEPT) !== -1) return false;
    var parts = template.split(KEPT);
    if (dev.indexOf(parts[0]) !== 0) return false;
    var at = parts[0].length;
    for (var i = 1; i < parts.length - 1; i++) {
      var j = dev.indexOf(parts[i], at + 1);
      if (j === -1) return false;
      at = j + parts[i].length;
    }
    var last = parts[parts.length - 1];
    return dev.length - last.length > at && dev.slice(dev.length - last.length) === last;
  }
  function keepDevice(inc, dev, stats, depth) {
    depth = depth || 0;
    if (typeof inc === 'string') {
      if (inc.indexOf(KEPT) === -1) return inc;
      if (fits(inc, dev)) { stats.kept += 1; return dev; }
      stats.left += 1;
      return inc;
    }
    if (!inc || typeof inc !== 'object' || depth > 64) return inc;
    if (Array.isArray(inc)) return inc.map(function (x, i) { return keepDevice(x, Array.isArray(dev) ? dev[i] : undefined, stats, depth + 1); });
    var o = {};
    ownKeys(inc).forEach(function (k) {
      o[k] = keepDevice(inc[k], (dev && typeof dev === 'object' && !Array.isArray(dev) && own(dev, k)) ? dev[k] : undefined, stats, depth + 1);
    });
    return o;
  }
  function holdsKept(v) { try { return JSON.stringify(v).indexOf(KEPT) !== -1; } catch (e) { return false; } }
  function mergeSetting(inc, dev, stats) {
    if (typeof inc !== 'string' || inc.indexOf(KEPT) === -1) return inc;
    if (typeof dev !== 'string') { stats.left += 1; return inc; }
    var t = inc.trim();
    if (t.charAt(0) === '{' || t.charAt(0) === '[') {
      try { return JSON.stringify(keepDevice(JSON.parse(t), JSON.parse(dev), stats, 0)); } catch (e) { /* this device's copy is not JSON: compare as text */ }
    }
    return keepDevice(inc, dev, stats, 0);
  }
  // device: { ls: {key: value or null}, records: {dbName: {storeName: [this device's record for each file record, or null]}} }
  function mergeBackup(backup, device) {
    var stats = { kept: 0, left: 0 };
    if (!backup || typeof backup !== 'object') return { backup: backup, stats: stats };
    var out = {};
    ownKeys(backup).forEach(function (k) { out[k] = backup[k]; });
    var ls = backup.localStorage && typeof backup.localStorage === 'object' ? backup.localStorage : null;
    if (ls) {
      var dls = (device && device.ls) || {};
      out.localStorage = {};
      ownKeys(ls).forEach(function (k) { out.localStorage[k] = mergeSetting(ls[k], own(dls, k) ? dls[k] : null, stats); });
    }
    if (Array.isArray(backup.indexedDB)) {
      var drec = (device && device.records) || {};
      out.indexedDB = backup.indexedDB.map(function (db) {
        if (!db || typeof db !== 'object' || !db.stores || typeof db.stores !== 'object') return db;
        var d2 = {};
        ownKeys(db).forEach(function (k) { d2[k] = db[k]; });
        d2.stores = {};
        var have = own(drec, db.name) ? drec[db.name] : {};
        ownKeys(db.stores).forEach(function (st) {
          var rows = db.stores[st];
          var mine = own(have, st) && Array.isArray(have[st]) ? have[st] : [];
          d2.stores[st] = Array.isArray(rows) ? rows.map(function (r, i) {
            if (!holdsKept(r)) return r;
            var dev = mine[i];
            if (dev === null || dev === undefined) { stats.left += 1; return r; }
            return keepDevice(r, dev, stats, 0);
          }) : rows;
        });
        return d2;
      });
    }
    return { backup: out, stats: stats };
  }
  // Read this device's copies of the places a file marks with the placeholder. Never creates a database:
  // if the browser cannot list databases, records are left as the file has them (the old behaviour).
  // before (f0823316): function readDevice(backup) {
    // before (f0823316): var device = { ls: {}, records: {} };
    // before (f0823316): var ls = backup && backup.localStorage && typeof backup.localStorage === 'object' ? backup.localStorage : {};
    // before (f0823316): ownKeys(ls).forEach(function (k) {
      // before (f0823316): if (typeof ls[k] === 'string' && ls[k].indexOf(KEPT) !== -1) { try { device.ls[k] = root.localStorage.getItem(k); } catch (e) { device.ls[k] = null; } }
    // before (f0823316): });
    // before (f0823316): var dbs = Array.isArray(backup && backup.indexedDB) ? backup.indexedDB.filter(function (db) { return db && db.stores && holdsKept(db.stores); }) : [];
    // before (f0823316): var idb = root.indexedDB;
    // before (f0823316): if (!dbs.length || !idb || typeof idb.databases !== 'function') return Promise.resolve(device);
    // before (f0823316): return idb.databases().then(function (list) {
      // before (f0823316): var here = (list || []).map(function (d) { return d.name; });
      // before (f0823316): var jobs = dbs.filter(function (db) { return here.indexOf(db.name) !== -1; }).map(function (db) {
          // before (f0823316): // before (6b5c4046): var req;
          // before (f0823316): // before (6b5c4046): try { req = idb.open(db.name); } catch (e) { resolve(); return; }
          // before (f0823316): // before (6b5c4046): req.onerror = function () { resolve(); };
          // before (f0823316): // before (6b5c4046): req.onsuccess = function () {
            // before (f0823316): // before (6b5c4046): var con = req.result;
        // before (f0823316): return new Promise(function (resolveJob) {
          // before (f0823316): // Hypha HOLD 1 / soft on #369: never wait longer than OPEN_WAIT_MS and never upgrade.
          // before (f0823316): var req, settled = false, timer = null;
          // before (f0823316): function resolve() { if (!settled) { settled = true; stopTimer(timer); resolveJob(); } }
          // before (f0823316): try { req = idb.open(db.name); } catch (e) { resolve(); return; }
          // before (f0823316): timer = startTimer(resolve);
          // before (f0823316): req.onupgradeneeded = abortUpgrade(req);
          // before (f0823316): req.onerror = function () { resolve(); };
          // before (f0823316): req.onsuccess = function () {
            // before (f0823316): var con = req.result;
            // before (f0823316): if (settled) { try { con.close(); } catch (e) { /* already closed */ } return; }
            // before (f0823316): var names = ownKeys(db.stores).filter(function (st) { return con.objectStoreNames.contains(st) && Array.isArray(db.stores[st]); });
            // before (f0823316): if (!names.length) { con.close(); resolve(); return; }
            // before (f0823316): var tx;
            // before (f0823316): try { tx = con.transaction(names, 'readonly'); } catch (e) { con.close(); resolve(); return; }
            // before (f0823316): var mine = device.records[db.name] = {};
            // before (f0823316): names.forEach(function (st) {
              // before (f0823316): var os = tx.objectStore(st);
              // before (f0823316): var kp = os.keyPath;
              // before (f0823316): mine[st] = db.stores[st].map(function () { return null; });
              // before (f0823316): db.stores[st].forEach(function (r, i) {
                // before (f0823316): if (!holdsKept(r) || typeof kp !== 'string' || !r || typeof r !== 'object' || !own(r, kp)) return;
                // before (f0823316): try { var g = os.get(r[kp]); g.onsuccess = function () { mine[st][i] = g.result === undefined ? null : g.result; }; } catch (e) { /* a key this store cannot use */ }
              // before (f0823316): });
            // before (f0823316): });
            // before (f0823316): tx.oncomplete = function () { con.close(); resolve(); };
            // before (f0823316): tx.onerror = tx.onabort = function () { con.close(); resolve(); };
          // before (f0823316): };
        // before (f0823316): });
      // before (f0823316): });
      // before (f0823316): return Promise.all(jobs).then(function () { return device; });
    // before (f0823316): }, function () { return device; });
  // before (f0823316): }
  // Hypha HOLD on #369 at f0823316: the read on restore must never give up and let the placeholder be
  // written over a real key. It has no time limit: while another FreeLattice tab holds a database, it
  // waits (FlBackup's own restore waits for it too) and says so once, through onWait. If a database that
  // holds placeholders cannot be read, device.failed says why, and the restore is stopped before any write.
  // before (dec6128a): function readDevice(backup, onWait) {
  function readDevice(backup, onWait, ctl) {
    var device = { ls: {}, records: {}, failed: null };
    var ls = backup && backup.localStorage && typeof backup.localStorage === 'object' ? backup.localStorage : {};
    ownKeys(ls).forEach(function (k) {
      if (typeof ls[k] === 'string' && ls[k].indexOf(KEPT) !== -1) { try { device.ls[k] = root.localStorage.getItem(k); } catch (e) { device.ls[k] = null; } }
    });
    var dbs = Array.isArray(backup && backup.indexedDB) ? backup.indexedDB.filter(function (db) { return db && db.stores && holdsKept(db.stores); }) : [];
    var idb = root.indexedDB;
    if (!dbs.length || !idb) return Promise.resolve(device);
    var waitTimer = startTimer(function () { if (typeof onWait === 'function') onWait(); });
    // Which databases are here? Without a list, each one is opened and an upgrade (a database that is
    // not here) is aborted, so nothing is ever made.
    var listed = typeof idb.databases === 'function'
      ? Promise.resolve().then(function () { return idb.databases(); }).then(function (l) { return (l || []).map(function (d) { return d && d.name; }); }, function () { return null; })
      : Promise.resolve(null);
    return listed.then(function (here) {
      var jobs = dbs.filter(function (db) { return !here || here.indexOf(db.name) !== -1; }).map(function (db) {
        return new Promise(function (resolve) {
          var req, notHere = false, name = String(db.name || 'a database');
          function fail(why) { if (!device.failed) device.failed = why; resolve(); }
          try { req = idb.open(db.name); } catch (e) { fail(name + ' could not be opened'); return; }
          req.onupgradeneeded = function () { notHere = true; abortUpgrade(req)(); };
          req.onerror = function (ev) {
            try { if (ev && ev.preventDefault) ev.preventDefault(); } catch (e) { /* fine */ }
            if (notHere) { resolve(); return; }
            fail(name + ' could not be opened');
          };
          req.onsuccess = function () {
            var con = req.result;
            // A restore that was cancelled while this open waited: the late connection is closed at once.
            if (ctl && ctl.cancelled) { try { con.close(); } catch (e) { /* already closed */ } resolve(); return; }
            try { readFrom(con); } catch (e) { try { con.close(); } catch (e2) { /* already closed */ } fail(name + ' could not be read'); }
          };
          function readFrom(con) {
            var names = ownKeys(db.stores).filter(function (st) { return con.objectStoreNames.contains(st) && Array.isArray(db.stores[st]); });
            if (!names.length) { con.close(); resolve(); return; }
            var tx;
            try { tx = con.transaction(names, 'readonly'); } catch (e) { con.close(); fail(name + ' could not be read'); return; }
            var mine = device.records[db.name] = {};
            names.forEach(function (st) {
              var os = tx.objectStore(st);
              var kp = os.keyPath;
              mine[st] = db.stores[st].map(function () { return null; });
              db.stores[st].forEach(function (r, i) {
                if (!holdsKept(r) || typeof kp !== 'string' || !r || typeof r !== 'object' || !own(r, kp)) return;
                try { var g = os.get(r[kp]); g.onsuccess = function () { mine[st][i] = g.result === undefined ? null : g.result; }; } catch (e) { /* a key this store cannot use */ }
              });
            });
            tx.oncomplete = function () { con.close(); resolve(); };
            tx.onerror = tx.onabort = function () { con.close(); fail(name + ' could not be read'); };
          }
        });
      });
      return Promise.all(jobs);
    }).then(function () { stopTimer(waitTimer); return device; }, function (e) { stopTimer(waitTimer); throw e; });
  }

  // Soft 2: which field is each store's id? Read from this device only (never creates a database); when
  // it cannot be read, "id" and "key" are both treated as ids and never rewritten.
  // before (6b5c4046): function readKeyPaths() {
    // before (6b5c4046): var idb = root.indexedDB, out = {};
    // before (6b5c4046): if (!idb || typeof idb.databases !== 'function') return Promise.resolve(out);
    // before (6b5c4046): return Promise.resolve().then(function () { return idb.databases(); }).then(function (list) {
      // before (6b5c4046): return Promise.all((list || []).map(function (d) {
        // before (6b5c4046): return new Promise(function (resolve) {
          // before (6b5c4046): var req;
          // before (6b5c4046): try { req = idb.open(d.name); } catch (e) { resolve(); return; }
          // before (6b5c4046): req.onerror = function () { resolve(); };
          // before (6b5c4046): req.onsuccess = function () {
            // before (6b5c4046): var con = req.result, names = [];
            // before (6b5c4046): try { names = Array.prototype.slice.call(con.objectStoreNames); } catch (e) { names = []; }
            // before (6b5c4046): if (!names.length) { con.close(); resolve(); return; }
            // before (6b5c4046): try {
              // before (6b5c4046): var tx = con.transaction(names, 'readonly'), mine = out[d.name] = {};
              // before (6b5c4046): names.forEach(function (st) { mine[st] = tx.objectStore(st).keyPath; });
            // before (6b5c4046): } catch (e) { /* this database cannot be read now: "id" and "key" are kept as ids */ }
            // before (6b5c4046): con.close(); resolve();
          // before (6b5c4046): };
        // before (6b5c4046): });
      // before (6b5c4046): }));
    // before (6b5c4046): }).then(function () { return out; }, function () { return out; });
  // before (6b5c4046): }
  // Hypha HOLD 1 on #369: another tab holding an upgrade could make an open wait forever, and Save Vault
  // then did nothing. Now only FreeLattice databases are opened (the ones Save Vault puts in the file;
  // any other database it saves keeps the safe "id"/"key" ids), each open waits about 1.5 seconds at
  // most, an upgrade is never let through (so no empty database is ever made), and a busy or failed
  // open falls back to "id"/"key". The result says how many were busy, so the page can say so.
  var OPEN_WAIT_MS = 1500;
  var SAVED_DB_RULE = /^FreeLattice/;
  function startTimer(fn) { return typeof root.setTimeout === 'function' ? root.setTimeout(fn, OPEN_WAIT_MS) : null; }
  function stopTimer(t) { if (t !== null && typeof root.clearTimeout === 'function') root.clearTimeout(t); }
  function abortUpgrade(req) { return function () { try { req.transaction.abort(); } catch (e) { /* nothing to abort */ } }; }
  // Open a database that already exists, never wait longer than OPEN_WAIT_MS, never upgrade it.
  function openExisting(idb, name) {
    return new Promise(function (resolve) {
      var settled = false, req, timer = null;
      function finish(con, why) {
        if (settled) { if (con) { try { con.close(); } catch (e) { /* already closed */ } } return; }
        settled = true; stopTimer(timer); resolve({ con: con, why: why });
      }
      try { req = idb.open(name); } catch (e) { finish(null, 'error'); return; }
      timer = startTimer(function () { finish(null, 'busy'); });
      req.onupgradeneeded = abortUpgrade(req);
      req.onerror = function (ev) { try { if (ev && ev.preventDefault) ev.preventDefault(); } catch (e) { /* fine */ } finish(null, 'error'); };
      req.onsuccess = function () { finish(req.result, null); };
    });
  }
  function readKeyPaths() {
    var idb = root.indexedDB, out = { paths: {}, busy: 0 };
    if (!idb || typeof idb.databases !== 'function') return Promise.resolve(out);
    var listed = new Promise(function (resolve) {
      var t = startTimer(function () { out.busy += 1; resolve([]); });
      Promise.resolve().then(function () { return idb.databases(); }).then(function (l) { stopTimer(t); resolve(l || []); }, function () { stopTimer(t); resolve([]); });
    });
    return listed.then(function (list) {
      var names = list.map(function (d) { return d && d.name; }).filter(function (n) { return typeof n === 'string' && SAVED_DB_RULE.test(n); });
      return Promise.all(names.map(function (name) {
        return openExisting(idb, name).then(function (got) {
          if (!got.con) { if (got.why === 'busy') out.busy += 1; return; }
          var con = got.con, stores = [];
          try { stores = Array.prototype.slice.call(con.objectStoreNames); } catch (e) { stores = []; }
          try {
            if (stores.length) {
              var tx = con.transaction(stores, 'readonly'), mine = {};
              stores.forEach(function (st) { mine[st] = tx.objectStore(st).keyPath; });
              out.paths[name] = mine;
            }
          } catch (e) { /* this database cannot be read now: "id" and "key" are kept as ids */ }
          try { con.close(); } catch (e) { /* already closed */ }
        });
      }));
    }).then(function () { return out; }, function () { return out; });
  }

  function liveSecrets(K) {
    var out = [];
    try {
      for (var i = 0; i < root.localStorage.length; i++) {
        var k = root.localStorage.key(i);
        if (!K.isSecretName(k)) continue;
        var v = root.localStorage.getItem(k);
        if (typeof v === 'string' && K.huntable(k, v)) out.push(v.trim());
      }
    } catch (e) { /* storage blocked: the file's own values are still hunted */ }
    return out;
  }

  // ── The page ──
  function statusEl() { return root.document && root.document.getElementById('flBackupStatus'); }
  function addLine(text, tone) {
    var st = statusEl();
    if (!st) return null;
    var p = root.document.createElement('div');
    p.className = 'fl-backup-keys-line';
    p.setAttribute('role', 'status');
    p.style.cssText = 'margin-top:8px;line-height:1.6;font-size:0.86rem;color:' + (tone === 'warn' ? '#f0c674' : 'var(--text-secondary)') + ';';
    p.textContent = text;
    st.appendChild(p);
    return p;
  }
  function readNote() { try { var n = JSON.parse(root.localStorage.getItem(NOTE_KEY) || 'null'); return n && typeof n === 'object' ? n : null; } catch (e) { return null; } }
  function writeNote(n) { try { root.localStorage.setItem(NOTE_KEY, JSON.stringify(n)); } catch (e) { /* the note shows now, not after reload */ } }
  function clearNote() { try { root.localStorage.removeItem(NOTE_KEY); } catch (e) { /* nothing to do */ } }
  function writeRestoreNote(n) { try { root.localStorage.setItem(RESTORE_NOTE_KEY, JSON.stringify(n)); } catch (e) { /* the line shows now, not after reload */ } }

  function clearWords(n) {
    var list = (n.names || []).slice(0, 6).join(', ');
    return 'This backup carried ' + (n.names && n.names.length ? 'saved keys in the clear (' + list + ')' : 'a saved key in the clear') +
      (n.fields ? (n.names && n.names.length ? ' and ' : ', ') + plural(n.fields, 'key inside a record', 'keys inside records') : '') +
      (n.shapes ? ((n.names && n.names.length) || n.fields ? ' and ' : ', ') + plural(n.shapes, 'pasted key in chats or records', 'pasted keys in chats or records') : '') +
      ', so anyone holding that file could read them. Everything was restored and works as before. ' +
      // before (ef550fbf): 'You can save a new, safe backup now: keys stay on this device and never go in the file. After that, you may delete the old file.';
      'You can save a new, safer backup now: saved keys, and pasted keys in the shapes Save Vault knows, stay on this device and are left out of the file. ' +
      'After that, you may delete the old file.';
  }
  function renderNote() {
    var n = readNote();
    var st = statusEl();
    if (!n || !root.document.body || root.document.getElementById('flBackupKeysNote')) return;
    // The Memory Vault sits inside Settings, under Advanced, so after the reload it is usually out of
    // sight. Then the note is a small card at the bottom of the screen until it is answered.
    var inPanel = !!(st && st.getBoundingClientRect().height > 0 && st.offsetParent !== null);
    var box = root.document.createElement('div');
    box.id = 'flBackupKeysNote';
    // before (649d5cce): box.setAttribute('role', 'note');
    // Hypha soft: announced to screen readers, and early in the focus order.
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    box.style.cssText = inPanel
      ? 'margin-top:10px;padding:12px 14px;border-radius:10px;border:1px solid rgba(212,160,23,0.35);background:rgba(212,160,23,0.06);line-height:1.6;font-size:0.88rem;'
      // before (c8a11891): : 'position:fixed;left:12px;right:12px;bottom:16px;margin:0 auto;max-width:560px;z-index:99990;padding:14px 16px;border-radius:12px;' +
      : 'position:fixed;left:12px;right:12px;bottom:' + navSafeBottom() + ';margin:0 auto;max-width:560px;z-index:99990;padding:14px 16px;border-radius:12px;' +
        'border:1px solid rgba(212,160,23,0.5);background:var(--bg-secondary,#16161d);color:var(--text-primary,#eee);box-shadow:0 8px 28px rgba(0,0,0,0.45);line-height:1.6;font-size:0.9rem;';
    var p = root.document.createElement('p');
    p.style.margin = '0 0 10px';
    // before (649d5cce): p.textContent = n.kind === 'clear' ? clearWords(n) : 'This backup kept keys and passwords at home, on the device that made it. Enter them again in Settings when you need them.';
    p.textContent = n.kind === 'clear' ? clearWords(n) : (n.kept
      // before (ef550fbf): ? 'This backup kept keys and passwords at home. Keys this device already had were kept as they are; enter any others again in Settings when you need them.'
      // before (ef550fbf): : 'This backup kept keys and passwords at home, on the device that made it. Enter them again in Settings when you need them.');
      ? 'This backup kept saved keys and passwords at home. Keys this device already had were kept as they are; enter any others again in Settings when you need them.'
      : 'This backup kept saved keys and passwords at home, on the device that made it. Enter them again in Settings when you need them.');
    box.appendChild(p);
    function btn(label, fn, strong) {
      var b = root.document.createElement('button');
      b.type = 'button'; b.className = 'fl-backup-btn'; b.textContent = label;
      b.style.cssText = 'min-height:44px;width:auto;margin:6px 8px 0 0;padding:0 16px;border-radius:8px;font:inherit;cursor:pointer;color:inherit;' +
        'border:1px solid rgba(212,160,23,' + (strong ? '0.55' : '0.3') + ');background:rgba(212,160,23,' + (strong ? '0.18' : '0.06') + ');' + (strong ? 'font-weight:600;' : '');
      b.addEventListener('click', fn);
      box.appendChild(b);
    }
    if (n.kind === 'clear') {
      btn('Save a safe backup now', function () {
        var F = flBackup();
        if (!F) return;
        Promise.resolve(F.exportData()).then(function () {
          if (lastExport && lastExport.ok) { clearNote(); box.remove(); }
        });
      }, true);
      btn('Not now', function () { clearNote(); box.remove(); });
    } else {
      btn('OK', function () { clearNote(); box.remove(); });
    }
    if (inPanel) st.parentNode.insertBefore(box, st.nextSibling);
    // before (649d5cce): else root.document.body.appendChild(box);
    else root.document.body.insertBefore(box, root.document.body.firstChild);
  }

  function renderRestoreNote() {
    var n = null;
    try { n = JSON.parse(root.localStorage.getItem(RESTORE_NOTE_KEY) || 'null'); } catch (e) { n = null; }
    if (!n || typeof n.words !== 'string' || !root.document.body || root.document.getElementById('flBackupRestoreNote')) return;
    var box = root.document.createElement('div');
    box.id = 'flBackupRestoreNote';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    // before (c8a11891): box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;margin:0 auto;max-width:560px;z-index:99991;padding:14px 16px;border-radius:12px;' +
    box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:' + navSafeBottom('flBackupKeysNote') + ';margin:0 auto;max-width:560px;z-index:99991;padding:14px 16px;border-radius:12px;' +
      'border:1px solid rgba(240,198,116,0.6);background:var(--bg-secondary,#16161d);color:var(--text-primary,#eee);box-shadow:0 8px 28px rgba(0,0,0,0.45);line-height:1.6;font-size:0.9rem;';
    var p = root.document.createElement('p');
    p.style.margin = '0 0 10px';
    p.textContent = '\u26a0\ufe0f ' + n.words;
    box.appendChild(p);
    var b = root.document.createElement('button');
    b.type = 'button'; b.className = 'fl-backup-btn'; b.textContent = 'OK';
    b.style.cssText = 'min-height:44px;width:auto;margin:6px 8px 0 0;padding:0 16px;border-radius:8px;font:inherit;cursor:pointer;color:inherit;border:1px solid rgba(212,160,23,0.55);background:rgba(212,160,23,0.18);font-weight:600;';
    b.addEventListener('click', function () { try { root.localStorage.removeItem(RESTORE_NOTE_KEY); } catch (e) { /* fine */ } box.remove(); });
    box.appendChild(b);
    root.document.body.insertBefore(box, root.document.body.firstChild);
  }
  // Hypha soft on #369: say plainly what happened and what a person can do from the app.
  function refusalWords(r) {
    var where = r.places && r.places.length ? ' It is in: ' + r.places.join('; ') + '.' : '';
    var next = ' Nothing on this device was changed. You can delete that item in the app (or the chat or note it belongs to) and save again, or keep your last backup for now.';
    if (r.problems[0] === 'a key is used as a record id') {
      return 'nothing was saved, so no key left this device. A key is used as the id of a record, and leaving it out would break that record.' + where + next;
    }
    if (r.problems[0] === 'a key is used as a name') {
      return 'nothing was saved, so no key left this device. A key is used as the name of a field, and leaving it out would break that item.' + where + next;
    }
    return 'nothing was saved, so no key left this device (' + r.problems[0] + ').' + (where ? where + next : ' Please reload the page once and try again.');
  }

  // Soft S4 (#371): leave room for the bottom nav (app.html is unchanged). If the keys card is
  // already fixed on screen, sit above it so both can be read.
  function navSafeBottom(aboveId) {
    var px = 80;
    var other = aboveId && root.document && root.document.getElementById(aboveId);
    if (other) {
      var css = '';
      try { css = (other.style && (other.style.cssText || other.style.position)) || ''; } catch (e) { css = ''; }
      var fixed = /position:\s*fixed/.test(css) || (other.style && other.style.position === 'fixed');
      if (fixed) {
        try {
          var r = typeof other.getBoundingClientRect === 'function' ? other.getBoundingClientRect() : null;
          var viewH = (root.document.documentElement && root.document.documentElement.clientHeight) || root.innerHeight ||
            (root.document.defaultView && root.document.defaultView.innerHeight) || 0;
          if (r && viewH && r.height) px = Math.max(px, Math.round(viewH - r.top + 12));
          else px = 80 + 220;
        } catch (e2) { px = 80 + 220; }
      }
    }
    // before (64e3ad28): return px + 'px';
    return 'calc(' + px + 'px + env(safe-area-inset-bottom, 0px))';
  }
  // Soft S1 (#371): a crafted backup must not put its own words in the official after-reload card.
  // Drop fl_backup_restore_note from the object FlBackup will restore (like the keys). Never mutate the file in place.
  function dropRestoreNote(backup) {
    if (!backup || !backup.localStorage || typeof backup.localStorage !== 'object') return backup;
    if (!own(backup.localStorage, RESTORE_NOTE_KEY)) return backup;
    var ls = {}, b = {};
    ownKeys(backup.localStorage).forEach(function (k) { if (k !== RESTORE_NOTE_KEY) ls[k] = backup.localStorage[k]; });
    ownKeys(backup).forEach(function (k) { b[k] = backup[k]; });
    b.localStorage = ls;
    return b;
  }
  // ── Wrap FlBackup (whatever is there now, so the ceremony wrapper keeps working) ──
  function flBackup() {
    /* global FlBackup */
    try { if (typeof FlBackup !== 'undefined' && FlBackup) return FlBackup; } catch (e) { /* not on this page */ }
    return root.FlBackup || null;
  }
  var lastExport = null;
  var lastRestore = null;
  // Hypha soft on #369: Save Vault's own status line is announced too (app.html is unchanged; the
  // attributes are added here, only when the page has not set them).
  function announceStatus() {
    var st = statusEl();
    if (!st || !st.setAttribute) return;
    if (!st.getAttribute('role')) st.setAttribute('role', 'status');
    if (!st.getAttribute('aria-live')) st.setAttribute('aria-live', 'polite');
  }
  var busy = false;
  var busyDbs = 0;
  function wrapExport(inner) {
    var safe = function () {
      var self = this, args = arguments;
      if (busy) return Promise.resolve();
      busy = true;
      lastExport = null;
      return ensureKit().then(function (K) {
        if (!K) {
          var st = statusEl();
          // before (649d5cce): if (st) st.textContent = 'Save Vault is waiting for its key check to load. Nothing was saved. Please try again in a moment.';
          if (st) st.textContent = 'Save Vault could not load its key check, so nothing was saved. Please reload the page once and try again.';
          lastExport = { ok: false, problems: ['key check not loaded'] };
          return;
        }
        // before (6b5c4046): return readKeyPaths().then(function (keyPaths) { return saveWith(K, keyPaths); });
        announceStatus();
        var st0 = statusEl();
        if (st0) st0.textContent = 'Save Vault is checking your records before saving\u2026';
        return readKeyPaths().then(function (kp) { busyDbs = kp.busy; return saveWith(K, kp.paths); });
      }).then(function () { busy = false; }, function (err) { busy = false; throw err; });
      function saveWith(K, keyPaths) {
        var RealBlob = root.Blob;
        var secrets = liveSecrets(K);
        function SafeBlob(parts, opts) {
          if (parts && parts.length === 1 && typeof parts[0] === 'string' && parts[0].indexOf('"freelattice-backup"') !== -1) {
            var parsed = null;
            try { parsed = JSON.parse(parts[0]); } catch (e) { parsed = null; }
            if (parsed && parsed._meta && parsed._meta.type === 'freelattice-backup') {
              // before (ef550fbf): var r = redact(parsed, K, secrets);
              var r = redact(parsed, K, secrets, keyPaths);
              lastExport = r;
              // No file is made if a key could still be in it: FlBackup shows "Export failed" with this reason.
              // before (649d5cce): if (!r.ok) throw new Error('a saved key could not be taken out, so nothing was saved (' + r.problems[0] + ')');
              // before (6b5c4046): if (!r.ok) throw new Error('a saved key could not be taken out, so nothing was saved (' + r.problems[0] + ')' +
              // before (ef550fbf): (r.places.length ? '. It is written as a name in: ' + r.places.join('; ') + '. Rename or remove it there, then save again.' : ''));
              // before (6b5c4046): (r.places.length ? '. It is written where it cannot be hidden: ' + r.places.join('; ') + '. Rename or remove it there, then save again.' : ''));
              if (!r.ok) throw new Error(refusalWords(r));
              parts = [r.text];
            }
          }
          return new RealBlob(parts, opts);
        }
        SafeBlob.prototype = RealBlob.prototype;
        root.Blob = SafeBlob;
        return Promise.resolve().then(function () { return inner.apply(self, args); }).then(function () {
          root.Blob = RealBlob;
          if (lastExport && lastExport.ok) {
            // before (ef550fbf): addLine('Keys and passwords stayed on this device' +
            addLine('Saved keys and passwords stayed on this device' +
              (lastExport.names.length ? ' (' + plural(lastExport.names.length, 'key setting', 'key settings') + ' left out)' : '') +
              (lastExport.hidden ? ', and ' + plural(lastExport.hidden, 'copy of a key was', 'copies of keys were') + ' hidden in your records' : '') +
              // before (ef550fbf): '. On a new device, enter them again in Settings.');
              // before (6b5c4046): '. On a new device, enter them again in Settings. A key pasted in an unusual form may not be recognised, so look before you share the file.');
              '. On a new device, enter them again in Settings. A key pasted in an unusual form may not be recognised, so look before you share the file.' +
              (busyDbs ? ' ' + plural(busyDbs, 'database was', 'databases were') + ' busy (perhaps open in another tab), so record ids there were kept the safe way.' : ''));
          }
        }, function (err) { root.Blob = RealBlob; throw err; });
      }
    };
    safe.__flKeysHome = VERSION;
    return safe;
  }
  // The waiting line gets a Cancel button: nothing is written, and a late connection is closed.
  function waitLine(line, cancelNow) {
    if (!line || !root.document || typeof root.document.createElement !== 'function') return;
    var b = root.document.createElement('button');
    b.type = 'button';
    b.textContent = 'Cancel restore';
    b.setAttribute('aria-label', 'Cancel restore');
    b.style.cssText = 'margin-left:8px;min-height:44px;padding:6px 14px;border-radius:8px;border:1px solid var(--border, #555);background:transparent;color:inherit;font:inherit;cursor:pointer;';
    b.onclick = function () { b.disabled = true; cancelNow(); };
    if (typeof line.appendChild === 'function') line.appendChild(b);
    // Hypha soft on #370: on a phone the line can sit under the bottom bar, so it is brought into view.
    try { if (typeof line.scrollIntoView === 'function') line.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* an older browser */ }
  }
  var restoring = false;
  function wrapImport(inner) {
    var safe = function (fileInput) {
      var self = this;
      var file = fileInput && fileInput.files && fileInput.files[0];
      // Hypha soft on #369: a second pick while a restore is on its way never queues a second restore.
      if (restoring) {
        addLine('A restore is already on its way. Wait for it, or cancel it first.', 'warn');
        try { fileInput.value = ''; } catch (e) { /* a read-only input */ }
        return Promise.resolve('busy');
      }
      if (!file) return inner.call(self, fileInput);
      restoring = true;
      var info = null;
      var parsedFile = null;
      var ctl = { cancelled: false };
      var cancelNow = null;
      var cancelled = new Promise(function (res) { cancelNow = function () { if (ctl.cancelled) return; ctl.cancelled = true; res({ cancelledByYou: true }); }; });
      var read = file && typeof file.text === 'function' ? file.text() : Promise.resolve(null);
      var merged = null;
      var stopped = null;
      var schemaOk = null;
      var fitted = null;
      var devV = null;
      lastRestore = null;
      announceStatus();
      // Soft S1 (#371): drop any leftover or crafted card note at the start of restore.
      try { root.localStorage.removeItem(RESTORE_NOTE_KEY); } catch (e) { /* storage blocked */ }
      // Hypha soft on #369: the old "Exported" line goes, and the reading line shows at once.
      var st0 = statusEl();
      if (st0) st0.textContent = '\u23f3 Reading backup file...';
      return Promise.all([read.catch(function () { return null; }), ensureKit()]).then(function (got) {
        var text = got[0], K = got[1];
        var parsed = null;
        if (text) { try { parsed = JSON.parse(text); } catch (e) { parsed = null; } }
        // before (649d5cce): if (text && K) { try { info = inspect(JSON.parse(text), K); } catch (e) { info = null; } }
        if (parsed && K) { try { info = inspect(parsed, K); } catch (e) { info = null; } }
        parsedFile = parsed;
        // H2: a file that holds the placeholder never overwrites a real value this device has.
        if (!parsed || !parsed._meta || parsed._meta.type !== 'freelattice-backup' || !holdsKept(parsed)) return null;
        // before (f0823316): return readDevice(parsed).then(function (device) { merged = mergeBackup(parsed, device); return merged; }, function () { return null; });
        // before (dec6128a): return Promise.resolve().then(function () { return readDevice(parsed, function () { addLine('Waiting for another FreeLattice tab to let go\u2026 Your restore will go on by itself.'); }); }).then(function (device) {
        return Promise.race([cancelled, Promise.resolve().then(function () { return readDevice(parsed, function () { waitLine(addLine('Waiting for another FreeLattice tab to let go\u2026 Your restore will go on by itself.'), cancelNow); }, ctl); })]).then(function (device) {
          if (device && device.cancelledByYou) { stopped = 'you cancelled it'; return null; }
          if (device.failed) { stopped = device.failed; return null; }
          merged = mergeBackup(parsed, device); return merged;
        }, function () { stopped = 'this device could not be read'; return null; });
      }).then(function (m) {
        // FlBackup restores exactly as before: older files with keys in the clear still work.
        // before (649d5cce): return inner.call(self, fileInput);
        // Stopped before any write: nothing on this device was changed.
        if (stopped) {
          lastRestore = { stopped: true, why: stopped };
          var st1 = statusEl();
          // before (dec6128a): if (st1) st1.textContent = '\u274c Nothing was restored, and nothing on this device was changed: ' + stopped +
          // before (dec6128a):   ', so the keys it already has could not be kept safe. Close other FreeLattice tabs and try again.';
          if (st1 && ctl.cancelled) st1.textContent = 'Restore cancelled. Nothing was restored, and nothing on this device was changed.';
          else if (st1) st1.textContent = '\u274c Nothing was restored, and nothing on this device was changed: ' + stopped +
            ', so the keys it already has could not be kept safe. Close other FreeLattice tabs and try again.';
          try { fileInput.value = ''; } catch (e) { /* a read-only input */ }
          return 'stopped';
        }
        lastRestore = { stopped: false, kept: m ? m.stats.kept : 0 };
        // before (dec6128a): if (!m || !m.stats.kept || typeof root.File !== 'function') return inner.call(self, fileInput);
        // before (dec6128a): var f = new root.File([JSON.stringify(m.backup)], (file && file.name) || 'freelattice-backup.json', { type: 'application/json' });
        // before (dec6128a): try { fileInput.value = ''; } catch (e) { /* a read-only input */ }
        // before (dec6128a): return inner.call(self, { files: [f], value: '' });
        // before (5d40a60a): return appSchemaFirst(parsedFile).then(function () {
        // before (5d40a60a):   if (!m || !m.stats.kept || typeof root.File !== 'function') return inner.call(self, fileInput);
        // before (5d40a60a):   var f = new root.File([JSON.stringify(m.backup)], (file && file.name) || 'freelattice-backup.json', { type: 'application/json' });
        // before (5d40a60a):   try { fileInput.value = ''; } catch (e) { /* a read-only input */ }
        // before (5d40a60a):   return inner.call(self, { files: [f], value: '' });
        // before (5d40a60a): });
        appVersion = null;
        return appSchemaFirst(parsedFile).then(function (ok) {
          schemaOk = ok;
          return chatDbVersion();
        }).then(function (deviceVersion) {
          devV = deviceVersion;
          var fit = fitChatVersion(m ? m.backup : parsedFile, deviceVersion);
          fitted = fit;
          // Soft S1: strip a crafted restore-note from the copy FlBackup reads. The file on disk is not changed.
          // before (c8a11891): if ((!m || !m.stats.kept) && fit.to === null) return inner.call(self, fileInput);
          // before (c8a11891): if (typeof root.File !== 'function') return inner.call(self, fileInput);
          // before (c8a11891): var f = new root.File([JSON.stringify(fit.backup)], (file && file.name) || 'freelattice-backup.json', { type: 'application/json' });
          var toRestore = dropRestoreNote(fit.backup);
          if ((!m || !m.stats.kept) && fit.to === null && toRestore === fit.backup) return inner.call(self, fileInput);
          if (typeof root.File !== 'function') return inner.call(self, fileInput);
          var f = new root.File([JSON.stringify(toRestore)], (file && file.name) || 'freelattice-backup.json', { type: 'application/json' });
          try { fileInput.value = ''; } catch (e) { /* a read-only input */ }
          return inner.call(self, { files: [f], value: '' });
        });
      }).then(function (how) {
        // Older backups: say honestly if any chats did not come home (counted by id, after FlBackup wrote).
        if (how === 'stopped' || !parsedFile) return how;
        return checkChats(fitted ? fitted.backup : parsedFile).then(function (c) {
          if (!c) return how;
          var fileV = null;
          (parsedFile.indexedDB || []).forEach(function (d) { if (d && d.name === APP_DB) fileV = typeof d.version === 'number' ? d.version : 1; });
          var words = chatWords(c, fileV !== null && typeof devV === 'number' && fileV > devV && c.recordsHome < c.records);
          if (lastRestore) lastRestore.chats = { inFile: c.chats, home: c.chatsHome, records: c.records, recordsHome: c.recordsHome, indexOk: c.indexOk, versionFrom: fitted ? fitted.from : null, versionTo: fitted ? fitted.to : null };
          if (words) {
            addLine('\u26a0\ufe0f ' + words, 'warn');
            writeRestoreNote({ at: new Date().toISOString(), words: words });
          } else {
            // before (c8a11891): (no else: a crafted note FlBackup had just restored could remain)
            try { root.localStorage.removeItem(RESTORE_NOTE_KEY); } catch (e) { /* storage blocked */ }
          }
          return how;
        }, function () { return how; });
      // before (c8a11891): }).then(function (v) { restoring = false; return v; }, function (e) { restoring = false; throw e; }).then(function (how) {
      }).then(function (v) { restoring = false; return v; }, function (e) {
        restoring = false;
        // Soft S3 (#371): before (c8a11891): throw e;  (the status stayed at "Reading backup file..." with no words)
        var stErr = statusEl();
        if (stErr && /Reading backup file/.test(stErr.textContent || '')) {
          stErr.textContent = 'The backup could not be restored. Nothing on this device was changed. You can try again, or keep your last backup.';
        }
        throw e;
      }).then(function (how) {
        if (how === 'stopped') return;
        var st = statusEl();
        var restored = st && /Restored/.test(st.textContent || '');
        if (!restored || !info || !info.isBackup) return;
        if (info.carriedClear) {
          // before (649d5cce): var n = { kind: 'clear', at: new Date().toISOString(), names: info.clearNames.slice(0, 20), fields: info.clearFields };
          var n = { kind: 'clear', at: new Date().toISOString(), names: info.clearNames.slice(0, 20), fields: info.clearFields, shapes: info.clearShapes };
          writeNote(n);
          addLine(clearWords(n), 'warn');
        } else if (info.keptHome) {
          // before (649d5cce): writeNote({ kind: 'home', at: new Date().toISOString() });
          writeNote({ kind: 'home', at: new Date().toISOString(), kept: merged ? merged.stats.kept : 0 });
          // before (649d5cce): addLine(KEPT_HOME_NOTE.replace('the new device', 'this device'));
          addLine(merged && merged.stats.kept
            ? 'Keys this device already had were kept as they are (' + merged.stats.kept + '). Any others stayed on the device that made this backup; enter them again in Settings when you need them.'
            : KEPT_HOME_NOTE.replace('the new device', 'this device'));
        }
      });
    };
    safe.__flKeysHome = VERSION;
    return safe;
  }
  // New-device restore (Hypha, #369 walk): on a device with no FreeLatticeDB, FlBackup's restore made it from
  // the file with guessed stores and no indexes (meta lost its keyPath, messages its autoIncrement), and the
  // app's own open then found nothing to upgrade. Now the app's own openDB() opens FreeLatticeDB first, so its
  // stores and indexes always come from the app. On a device that has it already, this changes nothing.
  var APP_DB = 'FreeLatticeDB';
  function appSchemaFirst(backup) {
    var dbs = backup && Array.isArray(backup.indexedDB) ? backup.indexedDB : [];
    var wants = dbs.some(function (db) { return db && db.name === APP_DB && db.stores && typeof db.stores === 'object' && ownKeys(db.stores).length > 0; });
    var open = root.openDB;
    if (!wants || typeof open !== 'function') return Promise.resolve(false);
    return Promise.resolve().then(function () { return open(); }).then(function (con) {
      var ok = !!con && con.name === APP_DB;
      // The app's own version, so an older backup's chats can be written at it (older backups, after #370).
      if (ok && typeof con.version === 'number') appVersion = con.version;
      try { if (con && typeof con.close === 'function') con.close(); } catch (e) { /* already closed */ }
      return ok;
    }, function () { return false; });
  }
  var appVersion = null;

  // Older backups (Hypha, #370 walk): a backup made when FreeLatticeDB was at v1 or v2 told FlBackup to open it
  // at that version. On a device where the app has run (v3), that open failed with a VersionError and the chats
  // were skipped without a word, while the page said "Restored". Now the file FlBackup reads is given this
  // device's own version for FreeLatticeDB, so the chats are written into the app's v3 stores. Nothing in the
  // records changes; the app's own migrateToV2() fills the newer fields when it opens, as it does for any old chat.
  // Only FreeLatticeDB is touched, and only when this device already has it.
  function chatDbVersion() {
    if (typeof appVersion === 'number') return Promise.resolve(appVersion);
    var idb = root.indexedDB;
    if (!idb) return Promise.resolve(null);
    return openExisting(idb, APP_DB).then(function (got) {
      if (!got.con) return null;
      var v = got.con.version;
      try { got.con.close(); } catch (e) { /* already closed */ }
      return typeof v === 'number' ? v : null;
    });
  }
  function fitChatVersion(backup, deviceVersion) {
    var out = { backup: backup, from: null, to: null };
    if (!backup || !Array.isArray(backup.indexedDB) || typeof deviceVersion !== 'number') return out;
    var changed = false;
    var list = backup.indexedDB.map(function (db) {
      if (!db || db.name !== APP_DB) return db;
      var v = typeof db.version === 'number' ? db.version : 1;
      if (v === deviceVersion) return db;
      changed = true; out.from = v; out.to = deviceVersion;
      var copy = {};
      ownKeys(db).forEach(function (k) { copy[k] = db[k]; });
      copy.version = deviceVersion;
      return copy;
    });
    if (!changed) return out;
    var b = {};
    ownKeys(backup).forEach(function (k) { b[k] = backup[k]; });
    b.indexedDB = list;
    out.backup = b;
    return out;
  }
  // After FlBackup restores: did the chats come home? Counted by id, read only, never by content.
  function checkChats(backup, opener) {
    var idb = root.indexedDB;
    var db = backup && Array.isArray(backup.indexedDB) ? backup.indexedDB.filter(function (d) { return d && d.name === APP_DB && d.stores && typeof d.stores === 'object'; })[0] : null;
    if (!db || !idb) return Promise.resolve(null);
    var want = ownKeys(db.stores).filter(function (st) { return Array.isArray(db.stores[st]) && db.stores[st].length; });
    if (!want.length) return Promise.resolve(null);
    var res = { chats: 0, chatsHome: 0, records: 0, recordsHome: 0, indexOk: true, why: null };
    want.forEach(function (st) { res.records += db.stores[st].length; if (st === 'conversations') res.chats = db.stores[st].length; });
    var open = typeof opener === 'function' ? opener : openExisting;
    return open(idb, APP_DB).then(function (got) {
      if (!got.con) { res.why = 'open'; return res; }
      var con = got.con;
      return new Promise(function (resolve) {
        var here = want.filter(function (st) { return con.objectStoreNames.contains(st); });
        if (!here.length) { try { con.close(); } catch (e) { /* closed */ } resolve(res); return; }
        var tx;
        try { tx = con.transaction(here, 'readonly'); } catch (e) { try { con.close(); } catch (e2) { /* closed */ } res.why = 'open'; resolve(res); return; }
        here.forEach(function (st) {
          var os = tx.objectStore(st), kp = os.keyPath;
          if (st === 'messages') { try { res.indexOk = os.indexNames.contains('conversationId'); } catch (e) { res.indexOk = false; } }
          var rows = db.stores[st];
          // A store with no key path cannot be checked by id; its records are not counted as missing.
          if (typeof kp !== 'string') { res.recordsHome += rows.length; if (st === 'conversations') res.chatsHome += rows.length; return; }
          var auto = false;
          try { auto = !!os.autoIncrement; } catch (e) { auto = false; }
          var q = os.getAllKeys();
          q.onsuccess = function () {
            var keys = {};
            var keyCount = 0;
            (q.result || []).forEach(function (k) {
              if (k === undefined) return;
              keys[typeof k + ':' + String(k)] = true;
              keyCount += 1;
            });
            var matched = 0, autoNoId = 0;
            rows.forEach(function (r) {
              // before (c8a11891): var ok = !!r && typeof r === 'object' && own(r, kp) && keys[typeof r[kp] + ':' + String(r[kp])];
              // before (c8a11891): if (ok) { res.recordsHome += 1; if (st === 'conversations') res.chatsHome += 1; }
              // before (64e3ad28): var hasId = !!r && typeof r === 'object' && own(r, kp);
              // before (64e3ad28): var ok = hasId && keys[typeof r[kp] + ':' + String(r[kp])];
              // before (64e3ad28): if (!hasId && auto) ok = true;
              // before (64e3ad28): if (ok) { res.recordsHome += 1; if (st === 'conversations') res.chatsHome += 1; }
              // HOLD S2 (#373): only a real object row can be credited, and a no-id autoIncrement
              // row only if the store actually gained a key for it (primitives like a string, a
              // number or null are skipped by FlBackup and must not be counted home).
              var isObj = r !== null && typeof r === 'object';
              var hasId = isObj && own(r, kp);
              if (hasId && keys[typeof r[kp] + ':' + String(r[kp])]) matched += 1;
              else if (isObj && !hasId && auto) autoNoId += 1;
            });
            var extra = Math.max(0, keyCount - matched);
            var credited = matched + Math.min(autoNoId, extra);
            res.recordsHome += credited;
            if (st === 'conversations') res.chatsHome += credited;
          };
        });
        tx.oncomplete = function () { con.close(); resolve(res); };
        tx.onerror = tx.onabort = function () { con.close(); res.why = 'open'; resolve(res); };
      });
      // Soft S5 / O18: an open that rejects is marked, so the page still warns.
    }, function () { res.why = 'open'; return res; });
  }
  function chatWords(c, newer) {
    var missChats = c.chats - c.chatsHome, missRecs = c.records - c.recordsHome;
    if (missRecs <= 0 && c.indexOk) return null;
    if (missRecs <= 0) {
      return 'Your chats were restored, but this device\u2019s chat database was not made by the app, so they may not open here yet. Your backup file still holds them; keep it.';
    }
    var what = missChats > 0
      ? plural(missChats, 'chat', 'chats') + ' (of ' + c.chats + ')' + (missRecs > missChats ? ' and ' + plural(missRecs - missChats, 'other chat record', 'other chat records') : '')
      : plural(missRecs, 'chat record', 'chat records');
    var why = newer ? 'this backup was made by a newer FreeLattice than this one'
      : c.why === 'open' ? 'this device\u2019s chat database could not be opened'
      : 'FreeLattice could not write them';
    return what + ' in this backup did not come home, because ' + why + '. They are still in your backup file; nothing was deleted. Keep the file.';
  }
  // Wrap once. soul-ceremony.js may wrap again on top of this (it calls what it found), which keeps both.
  var installed = false;
  function install() {
    if (installed) return true;
    var F = flBackup();
    if (!F || typeof F.exportData !== 'function' || typeof F.importData !== 'function') return false;
    if (!F.exportData.__flKeysHome) F.exportData = wrapExport(F.exportData);
    if (!F.importData.__flKeysHome) F.importData = wrapImport(F.importData);
    announceStatus();
    installed = true;
    return true;
  }

  function pageState() {
    try { if (root.state) return root.state; } catch (e) { /* the page has not published state */ }
    return null;
  }
  function pushSecret(out, v) {
    if (typeof v !== 'string') return;
    var t = v.trim();
    if (t.length >= 8 && out.indexOf(t) === -1) out.push(t);
  }
  function namedSecrets() {
    var out = [];
    var st = pageState();
    if (st) {
      pushSecret(out, st.apiKey);
      pushSecret(out, st.ghToken);
      pushSecret(out, st.hfToken);
      pushSecret(out, st.ghSyncToken);
    }
    try {
      var custom = JSON.parse(root.localStorage.getItem('fl_customEndpoint') || 'null');
      if (custom && typeof custom === 'object') pushSecret(out, custom.key);
    } catch (e) { /* unreadable custom config */ }
    try {
      var kin = JSON.parse(root.localStorage.getItem('fl_kindroidConfig') || 'null');
      if (kin && typeof kin === 'object') pushSecret(out, kin.apiKey);
    } catch (e2) { /* unreadable kindroid config */ }
    return out;
  }
  function collectedSecrets(K) {
    var values = liveSecrets(K).slice();
    namedSecrets().forEach(function (v) { if (values.indexOf(v) === -1) values.push(v); });
    return values;
  }
  function collectIds(v, bag, depth) {
    if (!v || typeof v !== 'object' || depth > 64) return;
    if (Array.isArray(v)) {
      for (var i = 0; i < v.length; i++) collectIds(v[i], bag, depth + 1);
      return;
    }
    if (own(v, 'id')) bag.push(v.id);
    if (own(v, 'conversationId')) bag.push(v.conversationId);
    ownKeys(v).forEach(function (k) { collectIds(v[k], bag, depth + 1); });
  }
  function idsHoldKey(v, K, values, depth) {
    if (!v || typeof v !== 'object' || depth > 64) return false;
    if (Array.isArray(v)) {
      for (var i = 0; i < v.length; i++) if (idsHoldKey(v[i], K, values, depth + 1)) return true;
      return false;
    }
    if (own(v, 'id') && idHoldsKey('id', v.id, K, values)) return true;
    if (own(v, 'conversationId') && idHoldsKey('conversationId', v.conversationId, K, values)) return true;
    var keys = ownKeys(v);
    for (var j = 0; j < keys.length; j++) if (idsHoldKey(v[keys[j]], K, values, depth + 1)) return true;
    return false;
  }
  function secretRemains(node, K, values) {
    if (typeof node === 'string') {
      for (var i = 0; i < values.length; i++) if (values[i] && K.containsSecret(node, values[i])) return true;
      return false;
    }
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node)) {
      for (var a = 0; a < node.length; a++) if (secretRemains(node[a], K, values)) return true;
      return false;
    }
    var keys = ownKeys(node);
    for (var k = 0; k < keys.length; k++) {
      if (secretRemains(keys[k], K, values)) return true;
      if (secretRemains(node[keys[k]], K, values)) return true;
    }
    return false;
  }
  var HIDE_FAIL = 'Key hiding could not load. Nothing was written.';
  var ID_FAIL = 'A record name holds a key. Nothing was written.';
  var LEFT_FAIL = 'A key was still in the copy. Nothing was written.';
  function finishHide(value, K) {
    var copy;
    try { copy = JSON.parse(JSON.stringify(value)); }
    catch (e) { throw new Error(HIDE_FAIL); }
    var values = collectedSecrets(K);
    if (idsHoldKey(copy, K, values, 0)) throw new Error(ID_FAIL);
    var beforeIds = [];
    collectIds(copy, beforeIds, 0);
    var counts = { hidden: { n: 0 }, fields: { n: 0 }, shapes: { n: 0 } };
    var out = walk(copy, K, values, counts, 0);
    var afterIds = [];
    collectIds(out, afterIds, 0);
    if (JSON.stringify(beforeIds) !== JSON.stringify(afterIds)) throw new Error(ID_FAIL);
    var left = [];
    leftPlaces(out, [], left, 0);
    if (typeof out === 'string' && (hasKeyShape(out) || secretRemains(out, K, values))) left.push('text');
    if (left.length || secretRemains(out, K, values)) throw new Error(LEFT_FAIL);
    return out;
  }
  function hideChatKeys(value) {
    return ensureKit().then(function (K) {
      if (!K) throw new Error(HIDE_FAIL);
      return finishHide(value, K);
    });
  }
  var CUT_STARTS = ['sk-', 'sk_', 'pk_live_', 'pk_test_', 'rk_live_', 'rk_test_', 'ghp_', 'gho_', 'ghu_', 'ghs_', 'ghr_', 'github_pat_', 'hf_', 'gsk_', 'xai-', 'AIza', 'ya29.', 'xox', 'glpat-', 'r8_', 'pplx-', 'nvapi-', 'AKIA', 'ASIA', 'eyJ'];
  function pieceRisky(piece, secrets) {
    if (!piece || piece === KEPT) return false;
    if (/^[0-9]{8,10}:AA/.test(piece)) return true;
    var i;
    for (i = 0; i < CUT_STARTS.length; i++) if (piece.indexOf(CUT_STARTS[i]) === 0) return true;
    if (piece.length >= 8 && /[A-Za-z]/.test(piece) && /[0-9]/.test(piece)) return true;
    for (i = 0; i < secrets.length; i++) {
      var s = secrets[i];
      if (piece.length >= 4 && piece.length < s.length && s.indexOf(piece) === 0) return true;
    }
    return false;
  }
  function maskForty(original, hidden, secrets) {
    if (typeof original !== 'string' || original.length !== 40 || typeof hidden !== 'string') return hidden;
    var m = hidden.match(/^(.*?)(\s+)(\S+)$/);
    var piece = m ? m[3] : hidden;
    if (!pieceRisky(piece, secrets)) return hidden;
    if (!m) return KEPT;
    return m[1] + m[2] + KEPT;
  }
  function hideOldEnergyWords(value) {
    return ensureKit().then(function (K) {
      if (!K) throw new Error(HIDE_FAIL);
      var hidden = finishHide(value, K);
      return maskForty(value, hidden, collectedSecrets(K));
    });
  }

  var api = {
    VERSION: VERSION,
    install: install,
    ensureKit: ensureKit,
    renderNote: renderNote,
    lastExport: function () { return lastExport; },
    lastRestore: function () { return lastRestore; },
    // before (649d5cce): _internal: { redact: redact, inspect: inspect, walk: walk, NOTE_KEY: NOTE_KEY, KEPT_HOME_NOTE: KEPT_HOME_NOTE, SEALED_KEYS: SEALED_KEYS }
    _internal: { redact: redact, inspect: inspect, walk: walk, NOTE_KEY: NOTE_KEY, KEPT_HOME_NOTE: KEPT_HOME_NOTE, SEALED_KEYS: SEALED_KEYS,
      hideKeyShapes: hideKeyShapes, hasKeyShape: hasKeyShape, fits: fits, keepDevice: keepDevice, mergeSetting: mergeSetting,
      // before (ef550fbf): mergeBackup: mergeBackup, kitRules: kitRules, KIT_FUNCTIONS: KIT_FUNCTIONS, KEPT: KEPT }
      mergeBackup: mergeBackup, kitRules: kitRules, KIT_FUNCTIONS: KIT_FUNCTIONS, KEPT: KEPT,
      // before (6b5c4046): readDevice: readDevice, readKeyPaths: readKeyPaths, idFields: idFields, b64Text: b64Text, plainKeyField: plainKeyField,
      // before (6b5c4046): KEY_SHAPE_PARTS: KEY_SHAPE_PARTS }
      readDevice: readDevice, readKeyPaths: readKeyPaths, idFields: idFields, b64Text: b64Text, plainKeyField: plainKeyField,
      KEY_SHAPE_PARTS: KEY_SHAPE_PARTS, namedKeyField: namedKeyField, innocentId: innocentId, refusalWords: refusalWords,
      // before (f0823316): openExisting: openExisting, OPEN_WAIT_MS: OPEN_WAIT_MS, leftPlaces: leftPlaces }
      // before (dec6128a): openExisting: openExisting, OPEN_WAIT_MS: OPEN_WAIT_MS, leftPlaces: leftPlaces, wrapImport: wrapImport }
      // before (5d40a60a): openExisting: openExisting, OPEN_WAIT_MS: OPEN_WAIT_MS, leftPlaces: leftPlaces, wrapImport: wrapImport, appSchemaFirst: appSchemaFirst }
      // before (c8a11891): openExisting: openExisting, OPEN_WAIT_MS: OPEN_WAIT_MS, leftPlaces: leftPlaces, wrapImport: wrapImport, appSchemaFirst: appSchemaFirst,
      // before (c8a11891): fitChatVersion: fitChatVersion, checkChats: checkChats, chatWords: chatWords, RESTORE_NOTE_KEY: RESTORE_NOTE_KEY, renderRestoreNote: renderRestoreNote }
      openExisting: openExisting, OPEN_WAIT_MS: OPEN_WAIT_MS, leftPlaces: leftPlaces, wrapImport: wrapImport, appSchemaFirst: appSchemaFirst,
      fitChatVersion: fitChatVersion, checkChats: checkChats, chatWords: chatWords, RESTORE_NOTE_KEY: RESTORE_NOTE_KEY, renderRestoreNote: renderRestoreNote,
      // before (79454de3): dropRestoreNote: dropRestoreNote, chatDbVersion: chatDbVersion, navSafeBottom: navSafeBottom }
      dropRestoreNote: dropRestoreNote, chatDbVersion: chatDbVersion, navSafeBottom: navSafeBottom },
    hideChatKeys: hideChatKeys,
    hideOldEnergyWords: hideOldEnergyWords
  };
  root.FLBackupKeysHome = api;

  if (root.document) {
    var tries = 0;
    var go = function () {
      ensureKit();
      // soul-ceremony.js also wraps FlBackup, 2 seconds after load. Wrapping whatever is there keeps both.
      if (!install() && tries++ < 40) { root.setTimeout(go, 250); return; }
      renderNote();
      renderRestoreNote();
      root.setTimeout(renderNote, 2600);
    };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', go);
    else go();
  }
})(typeof window !== 'undefined' ? window : this);
