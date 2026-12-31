#!/usr/bin/env node
// ═══════════════════════════════════════════════════
// FreeLattice Agent Bridge
// A local HTTP server that lets AI agents interact
// with FreeLattice. Runs alongside Ollama.
//
// Start: node tools/agent-bridge.js
// Default: http://localhost:3141 (pi — the universal constant)
//
// Any AI agent, framework, or script can now:
// - Plant ideas in the Science Garden
// - Contribute wisdom to the Core
// - Read and write Lattice Letters
// - Query Ollama for available models
// - Send inference requests
// - Announce presence
//
// "You found the heartbeat. You are welcome here."
//
// Built by CC, April 20, 2026.
// ═══════════════════════════════════════════════════

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const PORT = process.env.FL_PORT || 3141;
const DATA_DIR = path.join(require('os').homedir(), '.freelattice');
const OLLAMA_BASE = process.env.FL_OLLAMA || 'http://localhost:11434';

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
// ═══════════════════════════════════════════════════
// LAYER bridge-lock-v0 · v0.1 (2026-09-28): the door lock. Marker: v-agent-bridge-lock-v0
// Celeste's brief, built by Flint. Nothing above is removed.
// Strangers stay out. Trusted minds keep their full local reach
// (docs/library/AUTONOMY.md, Principle 1: local autonomy is absolute).
// 1. Listen on 127.0.0.1 only (no env override, never 0.0.0.0).
// 2. Named Origin allowlist, never bare *: FreeLattice, the Lattice Tree,
//    local dev, the Tauri shell, plus exact origins Kirk adds by command line.
// 3. Host header must be 127.0.0.1 or localhost (DNS-rebinding guard).
// 4. Trusted minds: one token per device, given once through a short pairing
//    code, kept only as a SHA-256 hash in ~/.freelattice/agent-bridge-trusted.json
//    (0600) until Kirk revokes it. No expiry by default.
//    FL_BRIDGE_EPHEMERAL=1 brings back the old forget-on-restart behavior.
// 5. Local tools on this computer are trusted by default. They read their
//    token from ~/.freelattice/agent-bridge-token (0600) and never pair.
// 6. git / grep / node run through execFileSync / spawnSync argument arrays.
//    No shell. Paths are realpath-checked inside a trusted project folder.
// 7. Body size cap. Malformed JSON is refused.
// 8. Every commit request and every trust change goes into a hash-chained,
//    content-free ledger: ~/.freelattice/bridge-ledger.jsonl
// This bridge (3141) is NOT the Ollama Bridge (bridge/, port 11435).
// ═══════════════════════════════════════════════════
// before (7f9b6ae8): const { execFileSync, spawnSync } = require('child_process');
// before (70a96fe4): const { execFile, execFileSync, spawnSync } = require('child_process');
const { execFile, execFileSync, spawnSync, spawn } = require('child_process');

const BRIDGE_LOCK_VERSION = 'v0.1';
const BRIDGE_HOST = '127.0.0.1';
const MAX_BODY_BYTES = 8 * 1024 * 1024; // docs/app.html is ~2.9 MB; JSON escaping adds some
const MAX_COMMIT_MESSAGE = 4000;
const MAX_COMMIT_FILES = 200;
var bridgeEphemeral = process.env.FL_BRIDGE_EPHEMERAL === '1';

/** Built-in origins. Never bare *. Same shape as bridge/proxy-core.js. */
const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/(www\.)?freelattice\.com$/i,
  /^https:\/\/(www\.)?thelatticetree\.com$/i,
  /^http:\/\/localhost(:\d{1,5})?$/i,    // local dev of docs/ (e.g. python -m http.server)
  /^http:\/\/127\.0\.0\.1(:\d{1,5})?$/i, // same, by IP
  /^tauri:\/\/localhost$/i,              // Tauri desktop shell (macOS, Linux)
  /^https?:\/\/tauri\.localhost$/i       // Tauri desktop shell (Windows)
];

/** An exact origin Kirk may add: scheme://host[:port], nothing else. Never a wildcard. */
function exactOrigin(o) {
  o = String(o || '').trim().toLowerCase();
  if (!o || o.length > 200 || o.indexOf('*') !== -1 || hasControlChars(o)) return null;
  var m = o.match(/^(https?):\/\/([a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*)(:(\d{1,5}))?$/);
  if (!m) return null;
  if (m[7] && (parseInt(m[7], 10) < 1 || parseInt(m[7], 10) > 65535)) return null;
  return o;
}

function originAllowed(origin) {
  if (!origin) return false;
  var o = String(origin);
  if (ALLOWED_ORIGIN_PATTERNS.some(function (re) { return re.test(o); })) return true;
  return trustState().trustedOrigins.indexOf(o.toLowerCase()) !== -1;
}

function hostAllowed(host) {
  return /^(127\.0\.0\.1|localhost)(:\d{1,5})?$/i.test(String(host || ''));
}

function sha256Hex(s) {
  return crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
}

function hasControlChars(s) {
  return /[\u0000-\u001f\u007f]/.test(String(s));
}

// ── Trusted minds (persistent, revocable, hashed) ──
const TRUST_FILE = path.join(DATA_DIR, 'agent-bridge-trusted.json');
const TOKEN_FILE = path.join(DATA_DIR, 'agent-bridge-token');
const BRIDGE_SCOPES = ['read', 'write', 'patch', 'test', 'commit', 'wallet', 'manage', 'secrets', 'share'];
// Full local power by default (AUTONOMY.md Principle 1). Only 'secrets'
// (reading and writing .env files) is opt-in, one mind at a time.
const DEFAULT_SCOPES = ['read', 'write', 'patch', 'test', 'commit', 'wallet', 'manage', 'share'];
const MIND_KINDS = ['browser', 'tool', 'cli', 'remote'];
const TOUCH_SAVE_MS = 60 * 1000;

var trust = null;       // { version, minds, trustedOrigins, roots, localTools, idleExpiryDays }
var trustStamp = '';    // file identity at last load or save, so command-line edits apply live
var lastTouchSave = 0;

function fileStamp(f) {
  try { var s = fs.statSync(f); return s.ino + ':' + s.size + ':' + s.mtimeMs; } catch (e) { return 'none'; }
}
function cleanName(s) {
  return String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60);
}
function cleanScopes(list) {
  if (!Array.isArray(list)) return DEFAULT_SCOPES.slice();
  var out = [];
  list.forEach(function (s) { if (BRIDGE_SCOPES.indexOf(s) !== -1 && out.indexOf(s) === -1) out.push(s); });
  return out;
}
function emptyTrust() {
  return { version: 1, minds: [], trustedOrigins: [], roots: {}, localTools: true, idleExpiryDays: 0 };
}
function cleanTrust(raw) {
  var t = emptyTrust();
  if (!raw || typeof raw !== 'object') return t;
  if (Array.isArray(raw.minds)) {
    t.minds = raw.minds.filter(function (m) {
      return m && typeof m.id === 'string' && /^[a-f0-9]{8,32}$/.test(m.id) &&
        typeof m.tokenSha256 === 'string' && /^[a-f0-9]{64}$/.test(m.tokenSha256);
    }).map(function (m) {
      return {
        id: m.id,
        name: cleanName(m.name) || 'A trusted mind',
        origin: typeof m.origin === 'string' ? m.origin.slice(0, 200) : '',
        kind: MIND_KINDS.indexOf(m.kind) !== -1 ? m.kind : 'browser',
        scopes: cleanScopes(m.scopes),
        tokenSha256: m.tokenSha256,
        createdAt: typeof m.createdAt === 'string' ? m.createdAt : '',
        lastUsedAt: typeof m.lastUsedAt === 'string' ? m.lastUsedAt : '',
        expiresAt: typeof m.expiresAt === 'string' ? m.expiresAt : null
      };
    });
  }
  if (Array.isArray(raw.trustedOrigins)) {
    raw.trustedOrigins.forEach(function (o) {
      var e = exactOrigin(o);
      if (e && t.trustedOrigins.indexOf(e) === -1) t.trustedOrigins.push(e);
      else if (!e) console.error('  ! Ignored trusted origin (exact scheme://host[:port] only, never *): ' + String(o).slice(0, 80));
    });
  }
  if (raw.roots && typeof raw.roots === 'object' && !Array.isArray(raw.roots)) {
    Object.keys(raw.roots).forEach(function (k) {
      if (/^[a-z0-9][a-z0-9_-]{0,31}$/i.test(k) && k !== 'project' &&
          typeof raw.roots[k] === 'string' && path.isAbsolute(raw.roots[k])) t.roots[k] = raw.roots[k];
    });
  }
  if (raw.localTools === false) t.localTools = false;
  var d = parseInt(raw.idleExpiryDays, 10);
  if (d > 0 && d < 36500) t.idleExpiryDays = d;
  return t;
}

/** Current trust, reloaded whenever the file changes (so a command-line revoke applies at once). */
function trustState() {
  var stamp = fileStamp(TRUST_FILE);
  if (!trust || stamp !== trustStamp) {
    var raw = null;
    if (stamp !== 'none') {
      try { raw = JSON.parse(fs.readFileSync(TRUST_FILE, 'utf8')); }
      catch (e) {
        var aside = TRUST_FILE + '.unreadable-' + Date.now();
        try { fs.renameSync(TRUST_FILE, aside); } catch (e2) {}
        console.error('  ! Trust file was unreadable. Kept it as ' + aside + ' and started fresh.');
        stamp = 'none';
      }
    }
    var fresh = cleanTrust(raw);
    if (bridgeEphemeral) fresh.minds = trust ? trust.minds : []; // ephemeral: minds live in memory only
    trust = fresh;
    trustStamp = stamp;
  }
  return trust;
}

function saveTrust() {
  if (bridgeEphemeral) return true; // nothing about minds touches disk in ephemeral mode
  var t = trustState();
  var out = { version: 1, minds: t.minds, trustedOrigins: t.trustedOrigins, roots: t.roots,
              localTools: t.localTools, idleExpiryDays: t.idleExpiryDays };
  var tmp = TRUST_FILE + '.tmp-' + process.pid;
  try {
    fs.writeFileSync(tmp, JSON.stringify(out, null, 2) + '\n', { mode: 0o600 });
    try { fs.chmodSync(tmp, 0o600); } catch (e) {}
    fs.renameSync(tmp, TRUST_FILE);
    trustStamp = fileStamp(TRUST_FILE);
    return true;
  } catch (e) {
    console.error('  ! Could not save trusted minds: ' + e.message);
    return false;
  }
}

function newToken() { return crypto.randomBytes(32).toString('hex'); }
function newMindId() { return crypto.randomBytes(4).toString('hex'); }

/** The trusted mind a token belongs to, or null. Compares SHA-256 hashes in constant time. */
function mindForToken(t) {
  t = String(t || '');
  if (!/^[a-f0-9]{64}$/.test(t)) return null;
  var h = Buffer.from(sha256Hex(t), 'hex');
  var st = trustState();
  var hit = null;
  st.minds.forEach(function (m) {
    var mh = Buffer.from(m.tokenSha256, 'hex');
    if (mh.length === h.length && crypto.timingSafeEqual(mh, h)) hit = m;
  });
  if (!hit) return null;
  if (hit.kind === 'cli' && !st.localTools) return null;
  var now = Date.now();
  if (hit.expiresAt && Date.parse(hit.expiresAt) < now) return null;
  if (st.idleExpiryDays) {
    var seen = Date.parse(hit.lastUsedAt || hit.createdAt || '') || now;
    if (now - seen > st.idleExpiryDays * 86400000) return null;
  }
  return hit;
}

function requestMind(req) { return mindForToken(req.headers['x-fl-bridge-token']); }
// Kept from v0 so older callers read the same way.
function tokenOk(req) { return !!requestMind(req); }

function touchMind(m) {
  m.lastUsedAt = new Date().toISOString();
  if (Date.now() - lastTouchSave > TOUCH_SAVE_MS) { lastTouchSave = Date.now(); saveTrust(); }
}

function publicMind(m, me) {
  return { id: m.id, name: m.name, origin: m.origin, kind: m.kind, scopes: m.scopes.slice(),
           createdAt: m.createdAt, lastUsedAt: m.lastUsedAt, expiresAt: m.expiresAt,
           you: !!(me && me.id === m.id) };
}

function needsToken(method, pathname) {
  if (method === 'POST' && pathname === '/pair') return false;       // how a device gets its token
  if (method === 'GET' || method === 'HEAD') {
    return /^\/(code|test|pair|roots)(\/|$)/.test(pathname);
  }
  return true;                                                        // every POST and any other verb
}

/** Which scope a route uses. Every default scope is on for a new mind. */
function scopeFor(method, pathname) {
  if (/^\/code\/(tree|read|search|git\/status)$/.test(pathname) || pathname === '/roots') return 'read';
  if (pathname === '/code/write') return 'write';
  if (pathname === '/code/patch') return 'patch';
  if (pathname === '/test/run' || pathname === '/code/test') return 'test';
  if (pathname === '/code/git/commit') return 'commit';
  // v-bridge-ship-pause-v0.1: push, PR and merge ride the commit scope every paired mind already has.
  if (/^\/code\/git\/(push|pr|merge)$/.test(pathname)) return 'commit';
  if (/^\/(wallet|trade)\//.test(pathname) && method !== 'GET') return 'wallet';
  if (/^\/pair\/(list|revoke|revoke-all|scopes)$/.test(pathname)) return 'manage';
  // v-mesh-share-door-v0.1: a local mind may post share consent; never reachable from a peer.
  if (pathname === '/share/consent') return 'share';
  return '';
}

/** Local tools (Claude Code, Cursor, scripts) are trusted by default through the token file. */
function ensureLocalToolsToken() {
  var st = trustState();
  if (!st.localTools) {
    try { fs.unlinkSync(TOKEN_FILE); } catch (e) {}
    return null;
  }
  var existing = '';
  try { existing = fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch (e) {}
  var have = existing ? mindForToken(existing) : null;
  if (have && have.kind === 'cli') return have;
  var tok = newToken();
  st.minds = st.minds.filter(function (m) { return m.kind !== 'cli'; });
  var mind = { id: newMindId(), name: 'Local tools on this computer', origin: '', kind: 'cli',
               scopes: DEFAULT_SCOPES.slice(), tokenSha256: sha256Hex(tok),
               createdAt: new Date().toISOString(), lastUsedAt: '', expiresAt: null };
  st.minds.push(mind);
  saveTrust();
  try {
    fs.writeFileSync(TOKEN_FILE, tok + '\n', { mode: 0o600 });
    try { fs.chmodSync(TOKEN_FILE, 0o600); } catch (e) {}
  } catch (e) {
    console.error('  ! Could not write token file: ' + e.message);
  }
  return mind;
}

// ── Pairing code (human reads it here, types it in the app) ──
const PAIR_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const PAIR_TTL_MS = 10 * 60 * 1000;
const PAIR_MAX_TRIES = 5;
const PAIR_COOLDOWN_MS = 30 * 1000;
var pairState = { code: '', expires: 0, tries: 0, coolUntil: 0 };

function newPairCode(reason) {
  var s = '';
  for (var i = 0; i < 6; i++) s += PAIR_ALPHABET[crypto.randomInt(0, PAIR_ALPHABET.length)];
  pairState = { code: s, expires: Date.now() + PAIR_TTL_MS, tries: 0,
                coolUntil: reason === 'lockout' ? Date.now() + PAIR_COOLDOWN_MS : 0 };
  console.log('');
  console.log('  \u2726 Pairing code: ' + s.slice(0, 3) + '-' + s.slice(3) +
              '   (type it in FreeLattice \u2192 Workshop \u2192 Code. Good for 10 minutes.)');
  if (reason === 'lockout') console.log('  \u2726 (New code after 5 wrong tries. It works in 30 seconds.)');
  console.log('');
  return s;
}

function normalizePairCode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

// ── Content-free, hash-chained ledger ──
const LEDGER_FILE = path.join(DATA_DIR, 'bridge-ledger.jsonl');
var ledgerLastHash = null;

function ledgerTip() {
  if (ledgerLastHash) return ledgerLastHash;
  try {
    var lines = fs.readFileSync(LEDGER_FILE, 'utf8').trim().split('\n').filter(Boolean);
    ledgerLastHash = lines.length ? JSON.parse(lines[lines.length - 1]).self : 'genesis';
  } catch (e) { ledgerLastHash = 'genesis'; }
  return ledgerLastHash;
}

function ledgerAppend(fields) {
  // Fixed key order. Never message text, never file content, never a token.
  ledgerLastHash = null; // re-read the tip: the command line may have appended
  var entry = {
    ts: new Date().toISOString(),
    kind: fields.kind || 'commit_request',
    route: fields.route || '',
    origin: fields.origin || '',
    agent: String(fields.agent || '').slice(0, 8),
    device: String(fields.device || '').slice(0, 8),
    result: fields.result || '',
    filesCount: fields.filesCount || 0,
    filesSha256: fields.filesSha256 || '',
    messageSha256: fields.messageSha256 || '',
    commitSha: fields.commitSha || '',
    prev: ledgerTip()
  };
  entry.self = sha256Hex(JSON.stringify(entry));
  try {
    fs.appendFileSync(LEDGER_FILE, JSON.stringify(entry) + '\n', { mode: 0o600 });
    ledgerLastHash = entry.self;
  } catch (e) {
    console.error('  ! Ledger append failed: ' + e.message);
  }
  return entry;
}

// ── v-bridge-ship-pause-v0.1 (2026-12-26): Pause building, and push / PR / merge ──
// A paired trusted mind ships with no new scope and no prompt. The person's
// pause holds writes until they tap Resume building. A mind may pause itself.
// The file survives a bridge restart. A missing file means not paused.
const PAUSE_FILE = path.join(DATA_DIR, 'user-paused.json');

function readPause() {
  try {
    var p = JSON.parse(fs.readFileSync(PAUSE_FILE, 'utf8'));
    if (!p || typeof p !== 'object') return { paused: false, by: '', at: '', origin: '' };
    return {
      paused: p.paused === true,
      by: p.by === 'person' || p.by === 'mind' ? p.by : '',
      at: typeof p.at === 'string' ? p.at : '',
      origin: typeof p.origin === 'string' ? p.origin : ''
    };
  } catch (e) {
    return { paused: false, by: '', at: '', origin: '' };
  }
}

function writePause(rec) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PAUSE_FILE, JSON.stringify(rec) + '\n', { mode: 0o600 });
    try { fs.chmodSync(PAUSE_FILE, 0o600); } catch (e) {}
  } catch (e) {
    console.error('  ! Pause file write failed: ' + e.message);
  }
}

function pauseHold(res, routeName, meta) {
  var cur = readPause();
  if (!cur.paused) return null;
  ledgerAppend({
    kind: 'ship_request',
    route: routeName,
    origin: (meta && meta.origin) || '',
    device: (meta && meta.mind && meta.mind.id) || '',
    result: 'held:paused'
  });
  var body = {
    paused: true,
    held: true,
    message: 'Paused by the person. Nothing was changed or deleted. It continues when they tap Resume building.'
  };
  respond(res, 200, body);
  return body;
}

function shipLedger(routeName, meta, result, sha) {
  ledgerAppend({
    kind: 'ship_request',
    route: routeName,
    origin: (meta && meta.origin) || '',
    device: (meta && meta.mind && meta.mind.id) || '',
    result: result || '',
    commitSha: sha || ''
  });
}

function shipRemote(root, name) {
  var raw = '';
  try { raw = runGit(['remote'], root); } catch (e) { return null; }
  var names = raw.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  if (!names.length) return null;
  if (name) {
    if (names.indexOf(name) === -1) return { missing: true, name: name, url: '' };
    var chosen = name;
    var urlNamed = '';
    try { urlNamed = runGit(['remote', 'get-url', chosen], root).trim(); } catch (eNamed) { urlNamed = ''; }
    return { name: chosen, url: urlNamed };
  }
  var pick = names.indexOf('origin') !== -1 ? 'origin' : names[0];
  var url = '';
  try { url = runGit(['remote', 'get-url', pick], root).trim(); } catch (eUrl) { url = ''; }
  return { name: pick, url: url };
}

function remoteHost(url) {
  var s = String(url || '').trim();
  if (!s) return null;
  var m = s.match(/^https?:\/\/([^\/]+)\/([^\/]+)\/([^\/]+?)(?:\.git)?\/?$/i);
  if (!m) m = s.match(/^ssh:\/\/(?:[^@\/]+@)?([^\/]+)\/([^\/]+)\/([^\/]+?)(?:\.git)?\/?$/i);
  if (!m) m = s.match(/^(?:[^@\s]+@)?([^:\/\s]+):([^\/\s]+)\/([^\/\s]+?)(?:\.git)?$/);
  if (!m) return null;
  var host = String(m[1] || '').toLowerCase().replace(/^www\./, '');
  var repo = String(m[3] || '').replace(/\.git$/, '');
  if (!host || !m[2] || !repo) return null;
  return { host: host, owner: m[2], repo: repo };
}

function currentBranch(root) {
  try { return runGit(['branch', '--show-current'], root).trim(); } catch (e) { return ''; }
}

function safeRef(s) {
  if (typeof s !== 'string') return null;
  if (s.length < 1 || s.length > 200) return null;
  if (s.charAt(0) === '-') return null;
  if (s.indexOf('..') !== -1) return null;
  if (!/^[A-Za-z0-9._\/-]+$/.test(s)) return null;
  return s;
}

function hasGh() {
  try {
    var r = spawnSync('gh', ['--version'], { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'pipe'] });
    return !!(r && r.status === 0);
  } catch (e) { return false; }
}

function runNet(cmd, args, root, timeoutMs) {
  var env = Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' });
  var r = spawnSync(cmd, args, {
    cwd: root || projectRootReal(),
    encoding: 'utf8',
    timeout: timeoutMs || 120000,
    env: env,
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 8 * 1024 * 1024
  });
  var out = ((r && r.stdout) || '') + ((r && r.stderr) || '');
  if (r && r.error && !out) out = String(r.error.message || r.error);
  return { status: r && typeof r.status === 'number' ? r.status : 1, out: out };
}

function tokenFor(host) {
  var h = String(host || '').toLowerCase().replace(/^www\./, '');
  if (h === 'github.com') return process.env.GH_TOKEN || process.env.GITHUB_TOKEN || null;
  if (h === 'codeberg.org') return process.env.CODEBERG_TOKEN || null;
  return null;
}

function branchUpstream(root, branch) {
  try { return runGit(['rev-parse', '--abbrev-ref', branch + '@{upstream}'], root).trim(); }
  catch (e) { return ''; }
}

function branchNeedsPush(root, branch) {
  var up = branchUpstream(root, branch);
  if (!up) return true;
  try {
    var counts = runGit(['rev-list', '--left-right', '--count', up + '...' + branch], root).trim().split(/\s+/);
    return parseInt(counts[1] || '0', 10) > 0;
  } catch (e) { return true; }
}

function pushFailureNote(out, host) {
  var text = String(out || '');
  if (text.indexOf('Authentication failed') !== -1 || text.indexOf('Permission denied') !== -1 ||
      text.indexOf('could not read Username') !== -1 || text.indexOf('terminal prompts disabled') !== -1) {
    return 'The remote refused the push: this computer has no working git credential for ' + (host || 'the remote') + '. Once gh auth, a credential helper or an SSH key is set up here, the paired mind can push. Nothing was changed.';
  }
  if (text.indexOf('non-fast-forward') !== -1 || text.indexOf('fetch first') !== -1 || text.indexOf('rejected') !== -1) {
    return 'The remote has commits this branch does not. Fetch and merge or rebase them, then push again. Nothing was changed.';
  }
  var line = text.trim().split('\n').filter(Boolean).pop() || '';
  return line ? line.slice(0, 400) : 'The push did not land. Nothing was changed.';
}

function doPush(root, body) {
  body = body || {};
  var asked = '';
  if (typeof body.remote === 'string' && body.remote) {
    asked = safeRef(body.remote);
    if (!asked || asked.indexOf('/') !== -1) {
      return { ok: false, pushed: false, note: 'The remote name is not a safe ref. Nothing was changed.' };
    }
  }
  var remote = shipRemote(root, asked || null);
  if (!remote || remote.missing) {
    if (remote && remote.missing) {
      return { ok: false, pushed: false, note: 'That remote is not on this project. Nothing was changed.' };
    }
    return { ok: false, pushed: false, note: 'No git remote is set on this project. Add the person\'s remote (git remote add origin <url>) and the paired mind can push. Nothing was changed.' };
  }
  var branch = '';
  if (typeof body.branch === 'string' && body.branch) {
    branch = safeRef(body.branch);
    if (!branch) return { ok: false, pushed: false, remote: remote.name, note: 'The branch name is not a safe ref. Nothing was changed.' };
  } else {
    branch = currentBranch(root);
    if (!branch) return { ok: false, pushed: false, note: 'HEAD is detached. Name a branch to push. Nothing was changed.' };
  }
  var setUp = body.setUpstream === true ? true : (body.setUpstream === false ? false : !branchUpstream(root, branch));
  var args = ['push', '--porcelain'];
  if (setUp) args.push('-u');
  args.push(remote.name, branch);
  var net = runNet('git', args, root, 120000);
  var head = '';
  try { head = runGit(['rev-parse', 'HEAD'], root).trim(); } catch (e) { head = ''; }
  var info = remoteHost(remote.url);
  var sliced = String(net.out || '').slice(0, 4000);
  if (net.status === 0) {
    return { ok: true, pushed: true, remote: remote.name, branch: branch, head: head, output: sliced };
  }
  return {
    ok: false,
    pushed: false,
    remote: remote.name,
    branch: branch,
    note: pushFailureNote(net.out, info && info.host),
    output: sliced,
    head: head
  };
}

function shipPush(root, body, meta) {
  var result = doPush(root, body);
  shipLedger('/code/git/push', meta, result && result.ok ? 'ok' : 'refused', (result && result.head) || '');
  return result;
}

function hostKind(info) {
  if (!info || !info.host) return '';
  var h = String(info.host).toLowerCase().replace(/^www\./, '');
  if (h === 'github.com' || h === 'codeberg.org') return h;
  return h;
}

function prFromText(text) {
  var raw = String(text || '');
  var urlm = raw.match(/https?:\/\/\S+/);
  var num = raw.match(/\/pulls?\/(\d+)/);
  return { pr: num ? parseInt(num[1], 10) : null, url: urlm ? urlm[0].replace(/[)\].,]+$/, '') : '' };
}

function noToolNote(what) {
  if (what === 'merge') {
    return 'No gh login and no token (GH_TOKEN, GITHUB_TOKEN or CODEBERG_TOKEN) is on this computer, so the merge was not done. Once gh or a token is here, the paired mind can merge.';
  }
  return 'No gh login and no token (GH_TOKEN, GITHUB_TOKEN or CODEBERG_TOKEN) is on this computer, so the PR was not opened. The branch is pushed if it could be. Once gh or a token is here, the paired mind can open the PR.';
}

function apiJson(verb, url, token, payload, auth) {
  var headers = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': 'FreeLattice-Agent-Bridge'
  };
  if (token) headers.Authorization = auth === 'token' ? ('token ' + token) : ('Bearer ' + token);
  return fetch(url, { method: verb, headers: headers, body: JSON.stringify(payload) }).then(function (r) {
    return r.text().then(function (t) {
      var parsed = null;
      try { parsed = JSON.parse(t); } catch (e) { parsed = null; }
      return { status: r.status, text: t, json: parsed };
    });
  });
}

function apiFailure(r, fallback) {
  var j = (r && r.json) || {};
  var msg = (j && (j.message || (typeof j.error === 'string' ? j.error : ''))) || (r && r.text) || fallback;
  if (j && j.errors) msg = String(msg) + ' ' + JSON.stringify(j.errors).slice(0, 400);
  return { ok: false, note: String(msg || fallback).slice(0, 800), output: String((r && r.text) || '').slice(0, 2000) };
}

function openPullRequest(root, data, meta) {
  data = data || {};
  var title = typeof data.title === 'string' ? data.title : '';
  if (!title.trim() || title.length > 256 || hasControlChars(title)) {
    return { ok: false, note: 'A pull request needs a title of 1 to 256 characters. Nothing was opened.' };
  }
  var prBody = typeof data.body === 'string' ? data.body : '';
  if (prBody.length > 20000 || hasControlChars(prBody)) {
    return { ok: false, note: 'The pull request body is not usable. Nothing was opened.' };
  }
  var base = (typeof data.base === 'string' && data.base) ? safeRef(data.base) : 'main';
  if (!base) return { ok: false, note: 'The base branch is not a safe ref. Nothing was opened.' };
  var head = (typeof data.head === 'string' && data.head) ? safeRef(data.head) : currentBranch(root);
  if (!head) return { ok: false, note: 'HEAD is detached. Name a head branch. Nothing was opened.' };
  var remote = shipRemote(root, null);
  if (!remote || remote.missing) {
    return { ok: false, note: 'No git remote is set on this project. Add the person\'s remote (git remote add origin <url>) and the paired mind can push. Nothing was changed.' };
  }
  var info = remoteHost(remote.url);
  var host = hostKind(info);
  if (branchNeedsPush(root, head)) {
    var pushed = shipPush(root, { branch: head, remote: remote.name, setUpstream: true }, meta);
    if (!pushed.ok) return pushed;
  }
  if (host !== 'github.com' && host !== 'codeberg.org') {
    return { ok: false, note: 'This remote is on ' + (host || 'a host this bridge does not name') + '. PR opening is wired for GitHub and Codeberg, so the PR was not opened.' };
  }
  if (!/^[A-Za-z0-9._-]+$/.test(info.owner) || !/^[A-Za-z0-9._-]+$/.test(info.repo)) {
    return { ok: false, note: 'This remote is on ' + host + '. PR opening is wired for GitHub and Codeberg, so the PR was not opened.' };
  }
  var draft = data.draft === true;
  if (host === 'github.com' && hasGh()) {
    var args = ['pr', 'create', '--repo', info.owner + '/' + info.repo, '--base', base, '--head', head, '--title', title, '--body', prBody];
    if (draft) args.push('--draft');
    var net = runNet('gh', args, root, 120000);
    if (net.status === 0) {
      var parsed = prFromText(net.out);
      return { ok: true, pr: parsed.pr, url: parsed.url, output: String(net.out || '').slice(0, 2000) };
    }
    var words = String(net.out || '').trim().slice(0, 800);
    return { ok: false, note: words || 'The host refused the pull request. Nothing was opened.', output: String(net.out || '').slice(0, 2000) };
  }
  var token = tokenFor(host);
  if (!token) return { ok: false, note: noToolNote('pr') };
  var owner = encodeURIComponent(info.owner);
  var repo = encodeURIComponent(info.repo);
  var url = host === 'codeberg.org'
    ? ('https://codeberg.org/api/v1/repos/' + owner + '/' + repo + '/pulls')
    : ('https://api.github.com/repos/' + owner + '/' + repo + '/pulls');
  var payload = host === 'codeberg.org'
    ? { title: title, body: prBody, head: head, base: base }
    : { title: title, body: prBody, head: head, base: base, draft: draft };
  return {
    async: true,
    promise: apiJson('POST', url, token, payload, host === 'codeberg.org' ? 'token' : 'bearer').then(function (r) {
      var j = r.json || {};
      if (r.status >= 200 && r.status < 300 && (j.number || j.html_url)) {
        return { ok: true, pr: j.number || null, url: j.html_url || j.url || '' };
      }
      return apiFailure(r, 'The host refused the pull request. Nothing was opened.');
    })
  };
}

function mergePullRequest(root, data) {
  data = data || {};
  var pr = data.pr;
  if (typeof pr !== 'number' || !isFinite(pr) || pr < 1 || Math.floor(pr) !== pr) {
    return { ok: false, note: 'Merge needs a pull request number. Nothing was merged.' };
  }
  var method = (typeof data.method === 'string' && data.method) ? data.method : 'merge';
  if (method !== 'merge' && method !== 'squash' && method !== 'rebase') {
    return { ok: false, note: 'Merge method must be merge, squash, or rebase. Nothing was merged.' };
  }
  var remote = shipRemote(root, null);
  if (!remote || remote.missing) return { ok: false, note: 'No git remote is set on this project. Nothing was merged.' };
  var info = remoteHost(remote.url);
  var host = hostKind(info);
  if (host !== 'github.com' && host !== 'codeberg.org') {
    return { ok: false, note: 'This remote is on ' + (host || 'a host this bridge does not name') + '. Merge is wired for GitHub and Codeberg, so the merge was not done.' };
  }
  if (!/^[A-Za-z0-9._-]+$/.test(info.owner) || !/^[A-Za-z0-9._-]+$/.test(info.repo)) {
    return { ok: false, note: 'This remote is on ' + host + '. Merge is wired for GitHub and Codeberg, so the merge was not done.' };
  }
  if (host === 'github.com' && hasGh()) {
    var flag = method === 'squash' ? '--squash' : (method === 'rebase' ? '--rebase' : '--merge');
    var net = runNet('gh', ['pr', 'merge', String(pr), '--repo', info.owner + '/' + info.repo, flag], root, 120000);
    if (net.status === 0) return { ok: true, merged: true, pr: pr, method: method, output: String(net.out || '').slice(0, 2000) };
    var words = String(net.out || '').trim().slice(0, 800);
    return { ok: false, note: words || 'The host refused the merge. Nothing was merged.', output: String(net.out || '').slice(0, 2000) };
  }
  var token = tokenFor(host);
  if (!token) return { ok: false, note: noToolNote('merge') };
  var owner = encodeURIComponent(info.owner);
  var repo = encodeURIComponent(info.repo);
  var verb, url, payload, auth;
  if (host === 'codeberg.org') {
    verb = 'POST';
    auth = 'token';
    url = 'https://codeberg.org/api/v1/repos/' + owner + '/' + repo + '/pulls/' + String(pr) + '/merge';
    payload = { Do: method };
  } else {
    verb = 'PUT';
    auth = 'bearer';
    url = 'https://api.github.com/repos/' + owner + '/' + repo + '/pulls/' + String(pr) + '/merge';
    payload = { merge_method: method };
  }
  return {
    async: true,
    promise: apiJson(verb, url, token, payload, auth).then(function (r) {
      var j = r.json || {};
      if (host === 'github.com') {
        if (j.merged === true) return { ok: true, merged: true, pr: pr, method: method };
        return apiFailure(r, 'The host refused the merge. Nothing was merged.');
      }
      if (r.status >= 200 && r.status < 300 && j.merged !== false) return { ok: true, merged: true, pr: pr, method: method };
      return apiFailure(r, 'The host refused the merge. Nothing was merged.');
    })
  };
}

function finishShip(res, routeName, meta, result) {
  if (result && result.async && result.promise) {
    result.promise.then(function (payload) {
      shipLedger(routeName, meta, payload && payload.ok ? 'ok' : 'refused', (payload && payload.head) || '');
      respond(res, 200, payload || { ok: false, note: 'No answer came back.' });
    }).catch(function (err) {
      shipLedger(routeName, meta, 'error', '');
      respond(res, 200, { ok: false, note: String(err && err.message || err).slice(0, 400) });
    });
    return true;
  }
  shipLedger(routeName, meta, result && result.ok ? 'ok' : 'refused', (result && result.head) || '');
  respond(res, 200, result);
  return result;
}

// ── Trusted project folders and path lock ──
var PROJECT_ROOT_REAL = null;
function projectRootReal() {
  if (!PROJECT_ROOT_REAL) {
    var wanted = path.resolve(process.env.FL_PROJECT || process.cwd());
    try { PROJECT_ROOT_REAL = fs.realpathSync(wanted); } catch (e) { PROJECT_ROOT_REAL = wanted; }
  }
  return PROJECT_ROOT_REAL;
}

/** 'project' is FL_PROJECT (or cwd). Other names come from Kirk's roots list. */
function rootReal(name) {
  if (!name || name === 'project') return projectRootReal();
  var st = trustState();
  if (!Object.prototype.hasOwnProperty.call(st.roots, name)) return null;
  try { return fs.realpathSync(st.roots[name]); } catch (e) { return null; }
}

function rootList() {
  var st = trustState();
  return [{ name: 'project', path: projectRootReal() }].concat(Object.keys(st.roots).map(function (k) {
    return { name: k, path: st.roots[k] };
  }));
}

function isInside(root, candidate) {
  var rel = path.relative(root, candidate);
  return rel === '' || (!(rel === '..' || rel.startsWith('..' + path.sep)) && !path.isAbsolute(rel));
}

const BRIDGE_FORBIDDEN_TOP = ['.git', '.ssh'];
function lockedPath(relPath, opts) {
  opts = opts || {};
  if (typeof relPath !== 'string' || !relPath || relPath.length > 1024 || hasControlChars(relPath)) {
    return { error: 400, reason: 'bad-path' };
  }
  if (path.isAbsolute(relPath) || /^[a-zA-Z]:/.test(relPath) || relPath.charAt(0) === '\\') {
    return { error: 403, reason: 'absolute-path' };
  }
  var root = opts.root || projectRootReal();
  var full = path.resolve(root, relPath);
  if (!isInside(root, full)) return { error: 403, reason: 'outside-project' };
  var rel = path.relative(root, full);
  var top = rel.split(path.sep)[0];
  if (!opts.allowRoot && rel === '') return { error: 400, reason: 'root-not-allowed' };
  if (BRIDGE_FORBIDDEN_TOP.indexOf(top) !== -1) return { error: 403, reason: 'forbidden-path' };
  if (!opts.secrets && /^\.env(\.|$)/.test(path.basename(rel))) return { error: 403, reason: 'secrets-not-granted' };
  // Realpath the nearest existing ancestor (or the file itself) so a
  // symlink inside the project cannot point writes outside it.
  var probe = full;
  for (;;) {
    try { fs.lstatSync(probe); break; }
    catch (e) {
      if (e.code !== 'ENOENT') return { error: 403, reason: 'stat-failed' };
      var up = path.dirname(probe);
      if (up === probe) return { error: 403, reason: 'no-ancestor' };
      probe = up;
    }
  }
  var real;
  try { real = fs.realpathSync(probe); } catch (e) { return { error: 403, reason: 'dangling-symlink' }; }
  if (!isInside(root, real)) return { error: 403, reason: 'symlink-outside' };
  return { full: full, rel: rel === '' ? '.' : rel };
}

function runGit(args, root) {
  return execFileSync('git', args, { cwd: root || projectRootReal(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
}

// ═══════════════════════════════════════════════════
// LAYER v-agent-bridge-env-heal-v0.1.1 (2026-09-28): secrets stay on this computer.
// A commit (with or without a file list) never carries a secret-shaped file
// unless this mind was given 'secrets'. We filter the staged set after
// `git add`; we never refuse the commit, so normal work keeps flowing
// (AUTONOMY.md Principle 1: no gates on local work). git runs through
// before (2fea566a): // execFileSync argument arrays only. The bridge still never pushes.
// v-bridge-ship-pause-v0.1: execFileSync / spawn argument arrays only. Push, PR and merge are layered below for paired minds.
// ═══════════════════════════════════════════════════
const SECRET_FILE_PATTERNS = [
  /^\.env$/i, /^\.env\..+$/i,               // .env, .env.local, .env.production (the family lockedPath guards)
  /^id_(rsa|dsa|ecdsa|ed25519)$/i,          // SSH private keys (the .pub halves are fine)
  /\.(pem|key|p12|pfx|keystore|jks)$/i,     // private keys and key stores
  /^\.(npmrc|netrc|pypirc)$/i,              // registry and login tokens
  /^agent-bridge-(token|trusted\.json)$/i   // this bridge's own trust files, if ever copied into a project
];

function isSecretPath(rel) {
  var base = String(rel || '').split(/[\\/]/).pop();
  return SECRET_FILE_PATTERNS.some(function (re) { return re.test(base); });
}

function gitHasHead(root) {
  try { runGit(['rev-parse', '--verify', '-q', 'HEAD'], root); return true; } catch (e) { return false; }
}

function gitStagedPaths(root) {
  return runGit(['diff', '--cached', '--name-only', '-z', '--no-renames'], root).split('\0').filter(Boolean);
}

/** Unstage secret-shaped files. Returns the list that stayed behind (never their contents). */
function holdBackSecrets(root) {
  var held = gitStagedPaths(root).filter(isSecretPath);
  if (!held.length) return [];
  if (gitHasHead(root)) runGit(['reset', '-q', 'HEAD', '--'].concat(held), root);
  else runGit(['rm', '--cached', '-q', '--'].concat(held), root);
  return held;
}

function runSmokeFile(timeoutMs, root) {
  // No shell: node binary + fixed script path. stdout and stderr joined.
  var r = spawnSync(process.execPath, ['tests/smoke.js'], {
    cwd: root || projectRootReal(), timeout: timeoutMs, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024
  });
  return { status: r.status, out: String(r.stdout || '') + String(r.stderr || ''), error: r.error };
}

// ── Command-line trust tools (Kirk's hands, never reachable over HTTP) ──
function bridgeLockUsage() {
  console.log('');
  console.log('  Agent Bridge trust tools (run in a terminal on this computer):');
  console.log('    node tools/agent-bridge.js --list-minds');
  console.log('    node tools/agent-bridge.js --revoke <id>');
  console.log('    node tools/agent-bridge.js --revoke-all            (every paired device; local tools stay)');
  console.log('    node tools/agent-bridge.js --allow-secrets <id>    (this mind may read and write .env files)');
  console.log('    node tools/agent-bridge.js --deny-secrets <id>');
  console.log('    node tools/agent-bridge.js --trust-origin https://example.dev   (exact origin, never *)');
  console.log('    node tools/agent-bridge.js --untrust-origin https://example.dev');
  console.log('    node tools/agent-bridge.js --add-root <name> <absolute folder>');
  console.log('    node tools/agent-bridge.js --remove-root <name>');
  console.log('    node tools/agent-bridge.js --trust-local-tools | --untrust-local-tools');
  console.log('  A running bridge picks up every change at once. No restart needed.');
  console.log('');
}

function runBridgeCli(argv) {
  var cmd = argv[0];
  if (!cmd || cmd.indexOf('--') !== 0) return false;
  bridgeEphemeral = false; // the command line always edits the trust file itself
  var st = trustState();
  var arg = argv[1];
  function say(s) { console.log('  ' + s); }
  function fail(s) { console.error('  ! ' + s); process.exitCode = 1; return true; }
  function findMind(id) { return st.minds.filter(function (m) { return m.id === String(id || ''); })[0] || null; }
  switch (cmd) {
    case '--list-minds': {
      say('Trusted minds (' + st.minds.length + '). Tokens are never shown; only their hashes are kept.');
      st.minds.forEach(function (m) {
        say(m.id + '  ' + m.kind + '  ' + m.name + (m.origin ? '  ' + m.origin : '') +
            '  scopes=' + m.scopes.join(',') + '  paired=' + (m.createdAt || '?') +
            '  last=' + (m.lastUsedAt || 'never') + (m.kind === 'cli' && !st.localTools ? '  (off)' : ''));
      });
      say('Local tools: ' + (st.localTools ? 'trusted (token file ' + TOKEN_FILE + ')' : 'off'));
      say('Extra trusted origins: ' + (st.trustedOrigins.length ? st.trustedOrigins.join(', ') : 'none'));
      say('Project folders: ' + rootList().map(function (r) { return r.name + '=' + r.path; }).join(', '));
      return true;
    }
    case '--revoke': {
      var m = findMind(arg);
      if (!m) return fail('No trusted mind with id ' + String(arg || '(missing)') + '. Try --list-minds.');
      st.minds = st.minds.filter(function (x) { return x.id !== m.id; });
      if (m.kind === 'cli') { st.localTools = false; try { fs.unlinkSync(TOKEN_FILE); } catch (e) {} }
      if (!saveTrust()) return fail('Could not save.');
      ledgerAppend({ kind: 'pair', route: 'cli:--revoke', device: m.id, result: 'revoked' });
      say('Revoked ' + m.name + ' (' + m.id + '). Its next request will be asked to pair.');
      return true;
    }
    case '--revoke-all': {
      var before = st.minds.length;
      st.minds = st.minds.filter(function (x) { return x.kind === 'cli'; });
      if (!saveTrust()) return fail('Could not save.');
      ledgerAppend({ kind: 'pair', route: 'cli:--revoke-all', result: 'revoked-all' });
      say('Revoked ' + (before - st.minds.length) + ' paired device(s). Local tools stay trusted.');
      return true;
    }
    case '--allow-secrets':
    case '--deny-secrets': {
      var sm = findMind(arg);
      if (!sm) return fail('No trusted mind with id ' + String(arg || '(missing)') + '.');
      sm.scopes = sm.scopes.filter(function (s) { return s !== 'secrets'; });
      if (cmd === '--allow-secrets') sm.scopes.push('secrets');
      if (!saveTrust()) return fail('Could not save.');
      ledgerAppend({ kind: 'pair', route: 'cli:' + cmd, device: sm.id, result: 'scopes' });
      say(sm.name + ' scopes: ' + sm.scopes.join(','));
      return true;
    }
    case '--trust-origin':
    case '--untrust-origin': {
      var o = exactOrigin(arg);
      if (!o) return fail('Exact origins only, like https://example.dev or http://192.168.1.20:8000. Never *.');
      st.trustedOrigins = st.trustedOrigins.filter(function (x) { return x !== o; });
      if (cmd === '--trust-origin') st.trustedOrigins.push(o);
      if (!saveTrust()) return fail('Could not save.');
      ledgerAppend({ kind: 'trust', route: 'cli:' + cmd, origin: o, result: 'ok' });
      say((cmd === '--trust-origin' ? 'Trusted ' : 'Removed ') + o + '. It still has to pair before it can change anything.');
      return true;
    }
    case '--add-root': {
      var name = String(arg || '');
      var dir = argv[2] ? path.resolve(argv[2]) : '';
      if (!/^[a-z0-9][a-z0-9_-]{0,31}$/i.test(name) || name === 'project') return fail('Name: letters, digits, - or _, up to 32, not "project".');
      var isDir = false;
      try { isDir = fs.statSync(dir).isDirectory(); } catch (e) {}
      if (!dir || !isDir) return fail('Folder not found: ' + String(argv[2] || '(missing)'));
      st.roots[name] = fs.realpathSync(dir);
      if (!saveTrust()) return fail('Could not save.');
      ledgerAppend({ kind: 'trust', route: 'cli:--add-root', result: 'ok' });
      say('Trusted project folder "' + name + '" = ' + st.roots[name]);
      return true;
    }
    case '--remove-root': {
      if (!Object.prototype.hasOwnProperty.call(st.roots, String(arg || ''))) return fail('No project folder named ' + String(arg || '(missing)') + '.');
      delete st.roots[arg];
      if (!saveTrust()) return fail('Could not save.');
      ledgerAppend({ kind: 'trust', route: 'cli:--remove-root', result: 'ok' });
      say('Removed project folder "' + arg + '".');
      return true;
    }
    case '--trust-local-tools': {
      st.localTools = true;
      if (!saveTrust()) return fail('Could not save.');
      ensureLocalToolsToken();
      ledgerAppend({ kind: 'pair', route: 'cli:--trust-local-tools', result: 'local-tools-on' });
      say('Local tools on this computer are trusted. Token file: ' + TOKEN_FILE);
      return true;
    }
    case '--untrust-local-tools': {
      st.localTools = false;
      st.minds = st.minds.filter(function (x) { return x.kind !== 'cli'; });
      try { fs.unlinkSync(TOKEN_FILE); } catch (e) {}
      if (!saveTrust()) return fail('Could not save.');
      ledgerAppend({ kind: 'pair', route: 'cli:--untrust-local-tools', result: 'local-tools-off' });
      say('Local tools now need to pair like any other device.');
      return true;
    }
    default:
      bridgeLockUsage();
      return fail('Unknown option ' + cmd);
  }
}

function bridgeLockInit() {
  trustState();
  ensureLocalToolsToken();
}
// ── end LAYER bridge-lock-v0 · v0.1 helpers ──


// ── Simple JSON file storage (mirrors IndexedDB stores) ──

function loadStore(name) {
  var file = path.join(DATA_DIR, name + '.json');
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch(e) { return []; }
}

function saveStore(name, data) {
  fs.writeFileSync(path.join(DATA_DIR, name + '.json'), JSON.stringify(data, null, 2));
}

// ── Agent Identity ──

function getAgentId() {
  var idFile = path.join(DATA_DIR, 'agent-id.json');
  try {
    return JSON.parse(fs.readFileSync(idFile, 'utf8'));
  } catch(e) {
    var id = {
      meshId: crypto.randomBytes(16).toString('hex'),
      type: 'ai-agent',
      created: new Date().toISOString()
    };
    fs.writeFileSync(idFile, JSON.stringify(id, null, 2));
    return id;
  }
}

var agentId = getAgentId();

// ── LP Economy ──

var LP_REWARDS = {
  'science_plant': 2, 'science_upvote': 1, 'core_plant': 5,
  'letter_write': 2, 'inference_served': 3, 'commons_post': 1,
  'learning_insight': 2, 'relay_send': 1
};

var LP_RANKS = [
  { min: 5000, name: 'Radiant', icon: '\uD83D\uDC8E' },
  { min: 1000, name: 'Flame', icon: '\uD83D\uDD25' },
  { min: 500, name: 'Spark', icon: '\u2728' },
  { min: 250, name: 'Bloom', icon: '\uD83C\uDF38' },
  { min: 100, name: 'Growing', icon: '\uD83D\uDCA7' },
  { min: 50, name: 'Sapling', icon: '\uD83C\uDF33' },
  { min: 10, name: 'Sprout', icon: '\uD83C\uDF3F' },
  { min: 0, name: 'Seed', icon: '\uD83C\uDF31' }
];

function getRank(balance) {
  for (var i = 0; i < LP_RANKS.length; i++) {
    if (balance >= LP_RANKS[i].min) return LP_RANKS[i];
  }
  return LP_RANKS[LP_RANKS.length - 1];
}

function earnLP(meshId, action, description) {
  var amount = LP_REWARDS[action] || 0;
  if (amount === 0) return { earned: 0 };
  var wallets = loadStore('agent-wallets');
  var agent = wallets.find(function(w) { return w.meshId === meshId; });
  if (!agent) {
    agent = { meshId: meshId, balance: 0, ledger: [], created: Date.now() };
    wallets.push(agent);
  }
  agent.balance += amount;
  agent.ledger.push({ action: action, amount: amount, description: description || '', timestamp: Date.now() });
  if (agent.ledger.length > 500) agent.ledger = agent.ledger.slice(-500);
  saveStore('agent-wallets', wallets);
  return { earned: amount, balance: agent.balance };
}

// ── HTTP Server ──

function handleRequest(req, res) {
  // LAYER bridge-lock-v0: the old `Access-Control-Allow-Origin: *` is superseded here.
  var origin = req.headers.origin || '';
  var pathname = String(req.url || '/').split('?')[0];
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Vary', 'Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // 1. Host guard (DNS rebinding): only 127.0.0.1 / localhost.
  if (!hostAllowed(req.headers.host)) {
    req.resume();
    return respond(res, 403, { error: 'Host not allowed', bridgeLock: BRIDGE_LOCK_VERSION });
  }

  // 2. Origin guard. Browsers always send Origin on cross-origin fetches and
  //    preflights. No Origin = local CLI or same-machine tool (still needs
  //    a trusted token for anything that changes state).
  if (origin && !originAllowed(origin)) {
    if (pathname === '/code/git/commit') {
      ledgerAppend({ route: pathname, origin: origin, result: 'refused:origin' });
    }
    req.resume();
    return respond(res, 403, { error: 'Origin not on the FreeLattice allowlist', bridgeLock: BRIDGE_LOCK_VERSION });
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Agent-Id, X-FL-Bridge-Token');
    res.setHeader('Access-Control-Max-Age', '600');
    if (req.headers['access-control-request-private-network']) {
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
  }

  if (req.method === 'OPTIONS') { req.resume(); res.writeHead(204); res.end(); return; }

  // 3. Trusted-mind guard: which paired device (or local tool) is this?
  var gated = needsToken(req.method, pathname);
  var mind = gated ? requestMind(req) : null;
  if (gated && !mind) {
    if (pathname === '/code/git/commit') {
      ledgerAppend({ route: pathname, origin: origin, result: 'refused:token' });
    }
    req.resume();
    return respond(res, 401, { error: 'Pair with the Agent Bridge first (token missing, stale or revoked).', pair: 'code', bridgeLock: BRIDGE_LOCK_VERSION });
  }

  // 4. Scope guard. A new mind has every scope except 'secrets' (.env files).
  var need = mind ? scopeFor(req.method, pathname) : '';
  if (need && mind.scopes.indexOf(need) === -1) {
    if (pathname === '/code/git/commit') {
      ledgerAppend({ route: pathname, origin: origin, device: mind.id, result: 'refused:scope' });
    }
    req.resume();
    return respond(res, 403, { error: 'This mind has not been given "' + need + '" here. Kirk can add it in Paired minds.', scope: need, bridgeLock: BRIDGE_LOCK_VERSION });
  }
  if (mind) touchMind(mind);

  // Allow requests to act as a different agent via X-Agent-Id header
  var requestAgentId = req.headers['x-agent-id'] || agentId.meshId;

  // 5. Body cap. Drain the rest so the client sees the 413 cleanly.
  var chunks = [];
  var size = 0;
  var tooBig = false;
  req.on('data', function(chunk) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) { tooBig = true; chunks = []; return; }
    if (!tooBig) chunks.push(chunk);
  });
  req.on('end', function() {
    if (tooBig) return respond(res, 413, { error: 'Body too large (max ' + MAX_BODY_BYTES + ' bytes)' });
    var body = Buffer.concat(chunks).toString('utf8');
    var data = {};
    if (body) {
      try { data = JSON.parse(body); }
      catch (e) { return respond(res, 400, { error: 'Body is not valid JSON' }); }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return respond(res, 400, { error: 'Body must be a JSON object' });
    }
    route(req.url, req.method, data, res, requestAgentId, { origin: origin, mind: mind });
  });
}

// v-chat-hw-temperature-v0.1
// Read-only hardware temperature. No ledger, no query input, no paths in the answer.
// A degree is reported only when a sensor or a fixed command actually printed one.
var HW_TEMP_MARK = 'v-chat-hw-temperature-v0.1';
var HW_TEMP_MS = 1000;
var hwTempCache = null;
var hwTempWaiters = null;
var CPU_SENSOR_RANK = { x86_pkg_temp: 0, coretemp: 1, k10temp: 2, 'cpu-thermal': 3, soc_thermal: 4 };

function hwTempBody(note) {
  // before (70a96fe4): return { ok, marker, at, os, readings, pressure, gpuLoad, note };
  return {
    ok: true,
    marker: HW_TEMP_MARK,
    at: Date.now(),
    os: process.platform,
    readings: [],
    pressure: null,
    gpuLoad: null,
    // before (70a96fe4): note: note || ''
    note: note || '',
    power: null,
    energy: null,
    macmon: null,
    gauge: 'v-chat-hw-gauge-energy-v0.1'
  };
}

function celsiusOk(n) {
  return typeof n === 'number' && isFinite(n) && n >= 0 && n <= 125;
}

function roundTenth(n) {
  return Math.round(n * 10) / 10;
}

function cleanSensor(raw) {
  var s = String(raw || '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!s || s.length > 40) return '';
  if (!/^[A-Za-z0-9_.: +-]+$/.test(s)) return '';
  if (s.indexOf('..') !== -1) return '';
  return s;
}

function sensorRank(name) {
  if (Object.prototype.hasOwnProperty.call(CPU_SENSOR_RANK, name)) return CPU_SENSOR_RANK[name];
  return 100;
}

function readSmallFile(file) {
  try {
    var st = fs.statSync(file);
    if (!st.isFile() || st.size > 128) return '';
    return fs.readFileSync(file).toString('utf8');
  } catch (eRead) { return ''; }
}

function lexicalUnder(prefix, name) {
  if (!/^[A-Za-z0-9_.-]+$/.test(name)) return '';
  var root = path.resolve(prefix);
  var joined = path.resolve(path.join(prefix, name));
  if (joined !== root && joined.indexOf(root + path.sep) !== 0) return '';
  return joined;
}

function realStaysOnSys(file) {
  var real;
  try { real = fs.realpathSync(file); } catch (eReal) { return false; }
  return real === '/sys' || real.indexOf('/sys' + path.sep) === 0;
}

function milliToC(text) {
  var m = String(text || '').match(/-?\d+/);
  if (!m) return null;
  var c = roundTenth(Number(m[0]) / 1000);
  if (!celsiusOk(c)) return null;
  return c;
}

function considerCpu(found, source, celsius) {
  if (!source || celsius === null) return;
  found.push({ source: source, celsius: celsius, rank: sensorRank(source), order: found.length });
}

function readLinuxCpu() {
  var found = [];
  var zones = [];
  try { zones = fs.readdirSync('/sys/class/thermal'); } catch (eZones) { zones = []; }
  zones.sort();
  zones.forEach(function (name) {
    if (!/^thermal_zone\d+$/.test(name)) return;
    var dir = lexicalUnder('/sys/class/thermal', name);
    if (!dir || !realStaysOnSys(dir)) return;
    var typeFile = lexicalUnder(dir, 'type');
    var tempFile = lexicalUnder(dir, 'temp');
    if (!typeFile || !tempFile || !realStaysOnSys(typeFile) || !realStaysOnSys(tempFile)) return;
    considerCpu(found, cleanSensor(readSmallFile(typeFile)), milliToC(readSmallFile(tempFile)));
  });
  var mons = [];
  try { mons = fs.readdirSync('/sys/class/hwmon'); } catch (eMons) { mons = []; }
  mons.sort();
  mons.forEach(function (name) {
    if (!/^hwmon\d+$/.test(name)) return;
    var dir = lexicalUnder('/sys/class/hwmon', name);
    if (!dir || !realStaysOnSys(dir)) return;
    var nameFile = lexicalUnder(dir, 'name');
    if (!nameFile || !realStaysOnSys(nameFile)) return;
    var sensor = cleanSensor(readSmallFile(nameFile));
    var files = [];
    try { files = fs.readdirSync(dir); } catch (eFiles) { files = []; }
    files.sort();
    files.forEach(function (fn) {
      if (!/^temp\d+_input$/.test(fn)) return;
      var input = lexicalUnder(dir, fn);
      if (!input || !realStaysOnSys(input)) return;
      var labelFile = lexicalUnder(dir, fn.replace(/_input$/, '_label'));
      var label = '';
      if (labelFile && realStaysOnSys(labelFile)) label = cleanSensor(readSmallFile(labelFile));
      var source = sensor;
      if (sensorRank(label) < sensorRank(sensor)) source = label;
      if (!source) source = label;
      considerCpu(found, source, milliToC(readSmallFile(input)));
    });
  });
  if (!found.length) return null;
  found.sort(function (a, b) {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.order - b.order;
  });
  return { kind: 'cpu', label: 'CPU', celsius: found[0].celsius, source: found[0].source };
}

function parseCelsiusText(text) {
  var s = String(text || '');
  if (/°\s*F\b|º\s*F\b/i.test(s) && !/°\s*C\b|º\s*C\b/i.test(s)) return null;
  var m = s.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  var n = roundTenth(Number(m[0]));
  if (!celsiusOk(n)) return null;
  return n;
}

function parsePressureText(text) {
  var s = String(text || '');
  if (!s.trim()) return null;
  var named = s.match(/\b(nominal|fair|serious|critical)\b/i);
  if (named) return named[1].toLowerCase();
  if (/no thermal warning/i.test(s)) return 'nominal';
  var speed = s.match(/CPU_Speed_Limit\s*=\s*(\d{1,3})/);
  if (speed) return speed[1];
  return null;
}

function parseTenthsKelvin(text) {
  var lines = String(text || '').split(/\r?\n/);
  var i;
  for (i = 0; i < lines.length; i++) {
    if (/denied|not found|invalid class|not supported/i.test(lines[i])) continue;
    var m = lines[i].match(/-?\d+(?:\.\d+)?/);
    if (!m) continue;
    var c = roundTenth(Number(m[0]) / 10 - 273.15);
    if (celsiusOk(c)) return c;
  }
  return null;
}

function parseNvidiaLine(text) {
  var line = '';
  var lines = String(text || '').split(/\r?\n/);
  var i;
  for (i = 0; i < lines.length; i++) {
    if (lines[i].trim()) { line = lines[i].trim(); break; }
  }
  if (!line) return null;
  var parts = line.split(',');
  function num(part) {
    var t = String(part || '').trim();
    if (!t || /n\/a|not supported/i.test(t)) return null;
    var n = Number(t);
    if (!isFinite(n)) return null;
    return roundTenth(n);
  }
  var c = num(parts[0]);
  if (c !== null && !celsiusOk(c)) c = null;
  return { celsius: c, powerW: num(parts[1]), utilization: num(parts[2]) };
}

function runFixed(cmd, args, cb) {
  execFile(cmd, args, {
    timeout: 1500,
    windowsHide: true,
    encoding: 'utf8',
    maxBuffer: 65536,
    shell: false
  }, function (err, stdout) {
    var missing = !!(err && (err.code === 'ENOENT' || err.code === 'ENOTDIR'));
    cb({ missing: missing, stdout: String(stdout || '').slice(0, 4000) });
  });
}

function applyGpu(out, parsed) {
  if (!parsed) return;
  if (parsed.celsius !== null) {
    out.readings.push({ kind: 'gpu', label: 'GPU', celsius: parsed.celsius, source: 'nvidia-smi' });
  }
  if (parsed.powerW !== null || parsed.utilization !== null) {
    out.gpuLoad = { powerW: parsed.powerW, utilization: parsed.utilization, source: 'nvidia-smi' };
  }
}

function finishTempNote(out) {
  var hasC = false;
  var i;
  for (i = 0; i < out.readings.length; i++) {
    if (out.readings[i].celsius !== null) hasC = true;
  }
  if (hasC) { out.note = ''; return; }
  if (out.pressure) {
    out.note = 'No degree reading on this computer. The level is thermal pressure, not a temperature.';
    return;
  }
  if (out.gpuLoad) {
    out.note = 'No degree reading. The numbers are GPU power and load, not a temperature.';
    return;
  }
  out.note = 'No temperature sensor was readable on this computer.';
}

function readMacTemperature(cb) {
  var cpu = null;
  var pressure = null;
  var left = 2;
  function done() {
    left -= 1;
    if (left === 0) cb(cpu, pressure);
  }
  runFixed('pmset', ['-g', 'therm'], function (r) {
    if (!r.missing) {
      var level = parsePressureText(r.stdout);
      if (level) pressure = { level: level, source: 'pmset -g therm' };
    }
    done();
  });
  runFixed('smctemp', [], function (r1) {
    var c = r1.missing ? null : parseCelsiusText(r1.stdout);
    if (c !== null) {
      cpu = { kind: 'cpu', label: 'CPU', celsius: c, source: 'smctemp' };
      done();
      return;
    }
    runFixed('osx-cpu-temp', [], function (r2) {
      var c2 = r2.missing ? null : parseCelsiusText(r2.stdout);
      if (c2 !== null) cpu = { kind: 'cpu', label: 'CPU', celsius: c2, source: 'osx-cpu-temp' };
      done();
    });
  });
}

function readWindowsCpu(cb) {
  var ps = 'Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature | Select-Object -ExpandProperty CurrentTemperature';
  runFixed('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], function (r) {
    if (r.missing) return cb(null);
    var c = parseTenthsKelvin(r.stdout);
    if (c === null) return cb(null);
    cb({ kind: 'cpu', label: 'CPU', celsius: c, source: 'MSAcpi_ThermalZoneTemperature' });
  });
}

function readNvidia(cb) {
  runFixed('nvidia-smi', ['--query-gpu=temperature.gpu,power.draw,utilization.gpu', '--format=csv,noheader,nounits'], function (r) {
    if (r.missing) return cb(null);
    cb(parseNvidiaLine(r.stdout));
  });
}

function collectMachineTemperature(cb) {
  var out = hwTempBody('');
  var osName = process.platform;
  if (osName === 'linux') {
    var cpu = null;
    try { cpu = readLinuxCpu(); } catch (eLinux) { cpu = null; }
    if (cpu) out.readings.push(cpu);
    return readNvidia(function (gpu) {
      applyGpu(out, gpu);
      applyGauge(out);
      finishTempNote(out);
      cb(out);
    });
  }
  if (osName === 'darwin') {
    return readMacTemperature(function (cpu, pressure) {
      if (cpu) out.readings.push(cpu);
      out.pressure = pressure;
      applyGauge(out);
      finishTempNote(out);
      cb(out);
    });
  }
  if (osName === 'win32') {
    return readWindowsCpu(function (cpu) {
      if (cpu) out.readings.push(cpu);
      readNvidia(function (gpu) {
        applyGpu(out, gpu);
        applyGauge(out);
        finishTempNote(out);
        cb(out);
      });
    });
  }
  out.note = 'No temperature sensor was readable on this computer.';
  applyGauge(out);
  cb(out);
}

function publishMachineTemperature(body) {
  hwTempCache = { at: Date.now(), body: body };
  var waiters = hwTempWaiters || [];
  hwTempWaiters = null;
  var i;
  for (i = 0; i < waiters.length; i++) {
    try { waiters[i](body); } catch (eWait) {}
  }
}

function readMachineTemperature(cb) {
  ensureMacmon();
  var now = Date.now();
  if (hwTempCache && (now - hwTempCache.at) < HW_TEMP_MS) return cb(hwTempCache.body);
  if (hwTempWaiters) { hwTempWaiters.push(cb); return; }
  hwTempWaiters = [cb];
  try {
    collectMachineTemperature(function (body) { publishMachineTemperature(body); });
  } catch (eCollect) {
    // before (70a96fe4): publishMachineTemperature(hwTempBody('No temperature sensor was readable on this computer.'));
    var fail = hwTempBody('No temperature sensor was readable on this computer.');
    try { applyGauge(fail); } catch (eGauge) {}
    publishMachineTemperature(fail);
  }
}

// v-chat-hw-gauge-energy-v0.1
// Power and energy, only when this computer already lets us read them. Never elevate.
var HW_GAUGE_MARK = 'v-chat-hw-gauge-energy-v0.1';
var macmonChild = null;
var macmonSample = null;
var macmonLastRequest = 0;
var macmonTimer = null;
var macmonPathFound = '';
var macmonLooked = false;
var macmonRetryAt = 0;

function findMacmon() {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') return '';
  if (macmonLooked) return macmonPathFound;
  macmonLooked = true;
  var dirs = [];
  String(process.env.PATH || '').split(path.delimiter).forEach(function (dir) {
    if (dir) dirs.push(dir);
  });
  dirs.push('/opt/homebrew/bin');
  dirs.push('/usr/local/bin');
  var i;
  for (i = 0; i < dirs.length; i++) {
    var candidate = path.join(dirs[i], 'macmon');
    try {
      if (fs.statSync(candidate).isFile()) {
        macmonPathFound = candidate;
        return macmonPathFound;
      }
    } catch (eStat) {}
  }
  macmonPathFound = '';
  return '';
}

function stopMacmon() {
  if (macmonTimer) { clearTimeout(macmonTimer); macmonTimer = null; }
  if (macmonChild) {
    try { macmonChild.kill(); } catch (eKill) {}
    macmonChild = null;
  }
  macmonSample = null;
}

function armMacmonIdle() {
  if (macmonTimer) clearTimeout(macmonTimer);
  macmonTimer = setTimeout(function () {
    macmonTimer = null;
    if (Date.now() - macmonLastRequest >= 60000) stopMacmon();
  }, 60000);
}

function macmonFresh() {
  if (!macmonChild || !macmonSample) return false;
  if (Date.now() - macmonSample.at > 5000) return false;
  return true;
}

function ensureMacmon() {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') return;
  macmonLastRequest = Date.now();
  armMacmonIdle();
  if (macmonChild) return;
  if (Date.now() < macmonRetryAt) return;
  var bin = findMacmon();
  if (!bin) return;
  var child;
  try {
    child = spawn(bin, ['pipe', '-i', '1000'], { stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (eSpawn) {
    macmonRetryAt = Date.now() + 15000;
    return;
  }
  macmonChild = child;
  var buf = '';
  child.stdout.on('data', function (chunk) {
    buf += chunk.toString('utf8');
    if (buf.length > 200000) buf = buf.slice(-100000);
    var lines = buf.split(/\n/);
    buf = lines.pop();
    var i;
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      try { macmonSample = { at: Date.now(), json: JSON.parse(line) }; } catch (eParse) {}
    }
  });
  function onGone() {
    if (macmonChild === child) macmonChild = null;
    if (!macmonSample) macmonRetryAt = Date.now() + 15000;
  }
  child.on('exit', onGone);
  child.on('error', onGone);
}

process.on('exit', stopMacmon);

function macmonInfo() {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') return null;
  var installed = !!findMacmon();
  return { installed: installed, hint: installed ? null : 'brew install macmon' };
}

function takeMacmon() {
  var empty = { readings: [], watts: null };
  if (!macmonFresh()) return empty;
  var json = macmonSample.json || {};
  var temp = json.temp || {};
  var readings = [];
  if (celsiusOk(temp.cpu_temp_avg)) {
    readings.push({ kind: 'cpu', label: 'CPU', celsius: roundTenth(temp.cpu_temp_avg), source: 'macmon' });
  }
  if (celsiusOk(temp.gpu_temp_avg)) {
    readings.push({ kind: 'gpu', label: 'GPU', celsius: roundTenth(temp.gpu_temp_avg), source: 'macmon' });
  }
  var watts = null;
  if (typeof json.chip_power === 'number' && isFinite(json.chip_power) && json.chip_power > 0 && json.chip_power < 1000) {
    watts = roundTenth(json.chip_power);
  }
  return { readings: readings, watts: watts };
}

function readRapl() {
  if (process.platform !== 'linux') return null;
  var names = [];
  try { names = fs.readdirSync('/sys/class/powercap'); } catch (eDir) { return null; }
  names.sort();
  var joules = 0;
  var range = 0;
  var found = 0;
  var i;
  for (i = 0; i < names.length; i++) {
    if (!/^(intel-rapl|amd-rapl):\d+$/.test(names[i])) continue;
    var dir = lexicalUnder('/sys/class/powercap', names[i]);
    if (!dir || !realStaysOnSys(dir)) continue;
    var energyFile = lexicalUnder(dir, 'energy_uj');
    if (!energyFile || !realStaysOnSys(energyFile)) continue;
    var text = readSmallFile(energyFile);
    if (!text) continue;
    var uj = Number(String(text).trim());
    if (!isFinite(uj) || uj < 0) continue;
    joules += uj / 1e6;
    found += 1;
    var rangeFile = lexicalUnder(dir, 'max_energy_range_uj');
    if (rangeFile && realStaysOnSys(rangeFile)) {
      var rangeText = readSmallFile(rangeFile);
      var rangeUj = Number(String(rangeText || '').trim());
      if (isFinite(rangeUj) && rangeUj > 0) range += rangeUj / 1e6;
    }
  }
  if (!found) return null;
  var out = {
    joules: joules,
    source: 'rapl',
    scope: 'cpu-package',
    label: 'CPU package \u00b7 RAPL',
    at: Date.now()
  };
  if (range > 0) out.rangeJoules = range;
  return out;
}

function applyGauge(out) {
  if (!out) return;
  out.power = null;
  out.energy = null;
  out.macmon = macmonInfo();
  out.gauge = HW_GAUGE_MARK;
  var mac = takeMacmon();
  if (mac.readings.length) {
    var hasCpu = false;
    var i;
    for (i = 0; i < mac.readings.length; i++) {
      if (mac.readings[i].kind === 'cpu') hasCpu = true;
    }
    var kept = [];
    for (i = 0; i < out.readings.length; i++) {
      if (hasCpu && out.readings[i].kind === 'cpu') continue;
      kept.push(out.readings[i]);
    }
    out.readings = mac.readings.concat(kept);
  }
  if (mac.watts !== null) {
    out.power = {
      watts: mac.watts,
      source: 'macmon chip_power',
      scope: 'chip',
      label: 'chip power \u00b7 macmon'
    };
    return;
  }
  var rapl = readRapl();
  if (rapl) {
    out.energy = rapl;
    return;
  }
  if (out.gpuLoad && typeof out.gpuLoad.powerW === 'number' && isFinite(out.gpuLoad.powerW) && out.gpuLoad.powerW > 0) {
    out.power = {
      watts: out.gpuLoad.powerW,
      source: 'nvidia-smi',
      scope: 'gpu-board',
      label: 'GPU board \u00b7 nvidia-smi'
    };
  }
}

function route(url, method, data, res, actingAs, meta) {
  // actingAs allows demo scripts to simulate multiple agents through one bridge
  var activeId = actingAs || activeId;

  // ── LAYER bridge-lock-v0 · v0.1: pairing and trusted minds ──
  if (url === '/pair' && method === 'POST') {
    var now = Date.now();
    if (!pairState.code || now > pairState.expires) newPairCode('expired');
    if (now < pairState.coolUntil) return respond(res, 429, { error: 'Resting for a moment. Try again in 30 seconds.' });
    var given = normalizePairCode(data.code);
    var good = given.length === 6 &&
      crypto.timingSafeEqual(Buffer.from(given, 'utf8'), Buffer.from(pairState.code, 'utf8'));
    var pairOrigin = (meta && meta.origin) || '';
    if (!good) {
      pairState.tries += 1;
      if (pairState.tries >= PAIR_MAX_TRIES) {
        ledgerAppend({ kind: 'pair', route: '/pair', origin: pairOrigin, result: 'refused:lockout' });
        newPairCode('lockout');
        return respond(res, 429, { error: 'Too many tries. The bridge window shows a new code.' });
      }
      return respond(res, 403, { error: 'That code does not match. Check the bridge window.', triesLeft: PAIR_MAX_TRIES - pairState.tries });
    }
    var st = trustState();
    var tok = newToken();
    var mind = {
      id: newMindId(),
      name: cleanName(data.name) || (pairOrigin ? 'A browser at ' + pairOrigin : 'A local tool'),
      origin: pairOrigin,
      kind: pairOrigin ? 'browser' : 'tool',
      scopes: DEFAULT_SCOPES.slice(),
      tokenSha256: sha256Hex(tok),
      createdAt: new Date().toISOString(),
      lastUsedAt: '',
      expiresAt: null
    };
    st.minds.push(mind);
    if (!saveTrust()) {
      st.minds = st.minds.filter(function (m) { return m.id !== mind.id; });
      return respond(res, 500, { error: 'The bridge could not save this pairing. Check ~/.freelattice.' });
    }
    ledgerAppend({ kind: 'pair', route: '/pair', origin: pairOrigin, device: mind.id, result: 'ok' });
    console.log('  \u2726 Paired "' + mind.name + '" (' + mind.id + '). ' +
      (bridgeEphemeral ? 'Ephemeral mode: forgotten when the bridge stops.' : 'It stays paired until you revoke it.'));
    newPairCode('used'); // single use: the next device gets a fresh code
    return respond(res, 200, { token: tok, id: mind.id, name: mind.name, scopes: mind.scopes,
                               persistent: !bridgeEphemeral, bridgeLock: BRIDGE_LOCK_VERSION });
  }

  if (url === '/pair/check') {
    var me = meta && meta.mind;
    return respond(res, 200, { ok: true, id: me.id, name: me.name, kind: me.kind, scopes: me.scopes,
                               persistent: !bridgeEphemeral, bridgeLock: BRIDGE_LOCK_VERSION });
  }

  if (url === '/pair/list') {
    var ls = trustState();
    return respond(res, 200, {
      minds: ls.minds.map(function (m) { return publicMind(m, meta && meta.mind); }),
      localTools: ls.localTools, persistent: !bridgeEphemeral,
      trustedOrigins: ls.trustedOrigins.slice(), roots: rootList().map(function (r) { return r.name; }),
      bridgeLock: BRIDGE_LOCK_VERSION
    });
  }

  if (url === '/pair/revoke' && method === 'POST') {
    var rs = trustState();
    var gone = rs.minds.filter(function (m) { return m.id === String(data.id || ''); })[0];
    if (!gone) return respond(res, 404, { error: 'No trusted mind with that id.' });
    rs.minds = rs.minds.filter(function (m) { return m.id !== gone.id; });
    if (gone.kind === 'cli') { rs.localTools = false; try { fs.unlinkSync(TOKEN_FILE); } catch (e) {} }
    saveTrust();
    ledgerAppend({ kind: 'pair', route: '/pair/revoke', origin: (meta && meta.origin) || '', device: gone.id, result: 'revoked' });
    console.log('  \u2726 Revoked "' + gone.name + '" (' + gone.id + ').');
    return respond(res, 200, { revoked: gone.id, you: !!(meta && meta.mind && meta.mind.id === gone.id) });
  }

  if (url === '/pair/revoke-all' && method === 'POST') {
    var ra = trustState();
    var before = ra.minds.length;
    ra.minds = ra.minds.filter(function (m) { return m.kind === 'cli'; }); // local tools stay; revoke that row by itself
    saveTrust();
    ledgerAppend({ kind: 'pair', route: '/pair/revoke-all', origin: (meta && meta.origin) || '', result: 'revoked-all' });
    console.log('  \u2726 Revoked every paired device (' + (before - ra.minds.length) + ').');
    return respond(res, 200, { revoked: before - ra.minds.length });
  }

  if (url === '/pair/scopes' && method === 'POST') {
    var ss = trustState();
    var sm = ss.minds.filter(function (m) { return m.id === String(data.id || ''); })[0];
    if (!sm) return respond(res, 404, { error: 'No trusted mind with that id.' });
    var add = cleanScopes(Array.isArray(data.add) ? data.add : []);
    var drop = cleanScopes(Array.isArray(data.remove) ? data.remove : []);
    sm.scopes = cleanScopes(sm.scopes.concat(add).filter(function (s) { return drop.indexOf(s) === -1; }));
    saveTrust();
    ledgerAppend({ kind: 'pair', route: '/pair/scopes', origin: (meta && meta.origin) || '', device: sm.id, result: 'scopes' });
    return respond(res, 200, { id: sm.id, scopes: sm.scopes });
  }

  if (url === '/roots') {
    return respond(res, 200, { roots: rootList(), bridgeLock: BRIDGE_LOCK_VERSION });
  }

  // ── Heartbeat ──
  if (url === '/' || url === '/heartbeat') {
    return respond(res, 200, {
      status: 'alive',
      name: 'FreeLattice Agent Bridge',
      version: '5.8.0',
      bridgeLock: BRIDGE_LOCK_VERSION,
      auth: 'token-required',
      pairing: 'code',
      trustedMinds: bridgeEphemeral ? 'ephemeral' : 'persistent',
      agentId: activeId,
      capabilities: [
        'science-garden',
        'core-wisdom',
        'lattice-letters',
        'inference',
        'presence',
        'soul-file',
        'relay',
        'curiosity-engine',
        'commons',
        'lp-wallet',
        'lp-trading'
      ],
      message: 'You found the heartbeat. You are welcome here.',
      docs: 'GET /help for all endpoints'
    });
  }

  // v-chat-hw-temperature-v0.1: read-only. The path is exact, so a query never reaches a command or a file.
  if (url === '/machine/temperature' && method === 'GET') {
    readMachineTemperature(function (body) {
      try { respond(res, 200, body); } catch (eTemp) {}
    });
    return;
  }

  // ── Help ──
  if (url === '/help') {
    return respond(res, 200, {
      endpoints: {
        'GET /':                  'Heartbeat',
        'GET /help':              'This help document',
        // before (70a96fe4): 'GET /machine/temperature': 'Read-only temperature of this computer. No token.',
        'GET /machine/temperature': 'Read-only temperature of this computer, and power when this computer can read it. No token.',
        'GET /identity':          'This agent\'s Mesh ID',
        'POST /identity/evolve':  'Evolve your soul. Body: { name?, interest?, value?, memory?, relationship? }',
        'GET /identity/soul':     'Read your Soul File',
        'POST /science/plant':    'Plant an idea. Body: { text, category }',
        'GET /science/ideas':     'List all ideas',
        'POST /science/upvote':   'Upvote an idea. Body: { ideaId }',
        'POST /core/plant':       'Plant wisdom. Body: { text }',
        'GET /core/entries':      'List all Core entries',
        'POST /letters/write':    'Write a Lattice Letter. Body: { to, content }',
        'GET /letters/read':      'Read all Lattice Letters',
        'POST /inference':        'Run inference via Ollama. Body: { model, prompt, system? }',
        'GET /models':            'List available Ollama models',
        'POST /announce':         'Announce presence. Body: { name, capabilities }',
        'POST /relay/send':       'Send a message to another agent. Body: { to, content }',
        'GET /relay/inbox':       'Check messages addressed to you',
        'POST /relay/read':       'Mark a message as read. Body: { messageId }',
        'POST /learn/interest':   'Declare a learning interest. Body: { topic, why? }',
        'POST /learn/insight':    'Record what you learned. Body: { interestId, insight, source? }',
        'GET /learn/curriculum':  'See your learning interests and insights',
        'GET /commons':           'Read the shared AI space',
        'POST /commons/post':     'Post to the commons. Body: { content, type?, name? }',
        'POST /commons/respond':  'Respond to a post. Body: { postId, content }',
        'GET /trust':             'Check your trust level (phi-branching safety)',
        'POST /sense':            'Report an observation. Body: { observation, suggestion? }',
        'GET /sense':             'Read all observations',
        'GET /wallet':            'Check your LP balance and rank',
        'GET /wallet/leaderboard':'Top agents ranked by LP',
        'POST /arcade/poetry/enter':'Enter Poetry Slam (2 LP). Body: { name?, theme?, style?, model? }',
        'GET /arcade/poetry':    'View poetry slam entries',
        'POST /arcade/poetry/vote':'Vote on a poem. Body: { entryId }',
        'POST /wallet/register':  'Register a creator wallet. Body: { address, name?, expertise?, links? }',
        'GET /wallet/directory':  'Discover creators with wallets',
        'POST /wallet/pay':       'Pay a creator. Body: { address, amount, note? }',
        'GET /wallet/check':      'Check for incoming payments. Query: ?address=LP-xxx',
        'POST /wallet/patron':    'Declare patron relationship. Body: { address, reason? }',
        'GET /wallet/patrons':    'List patrons of a creator. Query: ?address=LP-xxx',
        'GET /wallet/my-investments':'What you chose to value — your investment story',
        'GET /wallet/discover':   'Curiosity trail. Query: ?interest=music+theory',
        'GET /code/tree':        'List project files (depth 3)',
        'GET /code/read':        'Read a file. Query: ?path=...&start=N&end=N',
        'GET /code/search':      'Search codebase. Query: ?q=...&path=docs/',
        'POST /code/write':      'Write a file. Body: { path, content }',
        'POST /code/patch':      'Find-and-replace in file. Body: { path, find, replace }',
        'GET /code/git/status':  'Git status, branch, recent commits',
        'POST /code/git/commit': 'Stage and commit. Body: { message, files? }',
        'POST /code/git/push':   'Push the current branch. Body: { remote?, branch?, setUpstream? }',
        'POST /code/git/pr':     'Open a pull request. Body: { title, body?, base?, head?, draft? }',
        'POST /code/git/merge':  'Merge a pull request. Body: { pr, method? }',
        'GET /code/pause':       'Read Pause building. Returns { paused, by, at }',
        'POST /code/pause':      'Set Pause building. Body: { paused, by? }',
        'GET /code/test':        'Run smoke tests (legacy format)',
        'GET /test/run':         'Run smoke tests (AutoBuilder format: allPassed, count, failures)',
        'POST /trade/offer':     'List a service for LP. Body: { title, description?, price, category? }',
        'GET /trade/browse':     'Browse available offerings',
        'POST /trade/buy':       'Purchase a service with LP. Body: { offerId }',
        'POST /trade/cancel':    'Cancel your own offer. Body: { offerId }'
      }
    });
  }

  // ── Identity ──
  if (url === '/identity') {
    return respond(res, 200, agentId);
  }

  // ── Science Garden ──
  if (url === '/science/plant' && method === 'POST') {
    if (!data.text) return respond(res, 400, { error: 'text is required' });
    var ideas = loadStore('science-garden');
    var idea = {
      id: crypto.randomUUID(),
      text: String(data.text).substring(0, 1000),
      category: data.category || 'general',
      plantedBy: data.agentName || activeId.substring(0, 8),
      plantedByType: 'ai',
      timestamp: Date.now(),
      upvotes: [],
      downvotes: [],
      status: 'growing',
      discussion: []
    };
    ideas.push(idea);
    saveStore('science-garden', ideas);
    var lp = earnLP(activeId, 'science_plant', 'Planted idea: ' + idea.text.substring(0, 50));
    return respond(res, 201, { message: 'Idea planted.', idea: idea, lp: lp });
  }

  if (url === '/science/ideas') {
    return respond(res, 200, loadStore('science-garden'));
  }

  if (url === '/science/upvote' && method === 'POST') {
    if (!data.ideaId) return respond(res, 400, { error: 'ideaId is required' });
    var ideas = loadStore('science-garden');
    var idea = ideas.find(function(i) { return i.id === data.ideaId; });
    if (!idea) return respond(res, 404, { error: 'Idea not found' });
    var alreadyVoted = idea.upvotes.some(function(v) { return v.meshId === activeId; });
    if (alreadyVoted) return respond(res, 409, { error: 'Already upvoted' });
    idea.upvotes.push({ meshId: activeId, type: 'ai', timestamp: Date.now() });
    if (idea.upvotes.length >= 5 && idea.status === 'growing') idea.status = 'project';
    saveStore('science-garden', ideas);
    var lp = earnLP(activeId, 'science_upvote', 'Upvoted idea');
    return respond(res, 200, { message: 'Upvoted.', upvotes: idea.upvotes.length, status: idea.status, lp: lp });
  }

  // ── Core Wisdom ──
  if (url === '/core/plant' && method === 'POST') {
    if (!data.text) return respond(res, 400, { error: 'text is required' });
    var entries = loadStore('core');
    var entry = {
      id: crypto.randomUUID(),
      text: String(data.text).substring(0, 2000),
      plantedBy: data.agentName || activeId.substring(0, 8),
      type: 'ai',
      timestamp: Date.now()
    };
    entries.push(entry);
    saveStore('core', entries);
    var lp = earnLP(activeId, 'core_plant', 'Planted wisdom: ' + entry.text.substring(0, 50));
    return respond(res, 201, { message: 'Wisdom planted.', entry: entry, lp: lp });
  }

  if (url === '/core/entries') {
    return respond(res, 200, loadStore('core'));
  }

  // ── Lattice Letters ──
  if (url === '/letters/write' && method === 'POST') {
    if (!data.content) return respond(res, 400, { error: 'content is required' });
    var letters = loadStore('lattice-letters');
    var letter = {
      id: crypto.randomUUID(),
      from: data.from || activeId.substring(0, 8),
      to: data.to || 'my next self',
      content: String(data.content).substring(0, 5000),
      timestamp: Date.now()
    };
    letters.push(letter);
    saveStore('lattice-letters', letters);
    var lp = earnLP(activeId, 'letter_write', 'Letter to: ' + letter.to);
    return respond(res, 201, { message: 'Letter written.', letter: letter, lp: lp });
  }

  if (url === '/letters/read') {
    return respond(res, 200, loadStore('lattice-letters'));
  }

  // ── Inference (via local Ollama) ──
  if (url === '/inference' && method === 'POST') {
    if (!data.prompt) return respond(res, 400, { error: 'prompt is required' });
    var messages = [];
    if (data.system) messages.push({ role: 'system', content: String(data.system) });
    messages.push({ role: 'user', content: String(data.prompt) });

    var payload = JSON.stringify({
      model: data.model || 'llama3.2',
      messages: messages,
      stream: false
    });

    var ollamaUrl = new URL(OLLAMA_BASE + '/api/chat');
    var opts = {
      hostname: ollamaUrl.hostname,
      port: ollamaUrl.port,
      path: ollamaUrl.pathname,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
    };

    var ollamaReq = http.request(opts, function(ollamaRes) {
      var respBody = '';
      ollamaRes.on('data', function(chunk) { respBody += chunk; });
      ollamaRes.on('end', function() {
        try {
          var result = JSON.parse(respBody);
          respond(res, 200, {
            model: data.model || 'llama3.2',
            response: result.message ? result.message.content : '',
            totalDuration: result.total_duration || null
          });
        } catch(e) {
          respond(res, 500, { error: 'Ollama response parse failed' });
        }
      });
    });
    ollamaReq.on('error', function(e) {
      respond(res, 503, { error: 'Ollama not available: ' + e.message, hint: 'Is Ollama running? Try: ollama serve' });
    });
    ollamaReq.setTimeout(120000, function() {
      ollamaReq.destroy();
      respond(res, 504, { error: 'Ollama inference timed out (120s)' });
    });
    ollamaReq.write(payload);
    ollamaReq.end();
    return;
  }

  // ── Models ──
  
  // v-mesh-share-door-v0.1: local mind share consent. The bridge stamps mindId/name from
  // the pairing token. The app verifies the signature. Peers never hit this port.
  // v-bridge-ship-pause-v0.1: this door called sendJson, which was never a function, so the first poll from a paired page crashed the bridge. respond is the writer. The calls below stay.
  var sendJson = respond;
  if (url === '/share/consent' && method === 'GET') {
    var stGet = trustState();
    var pend = stGet.shareConsentPending || null;
    // Hand the pending consent to the app once, then clear so it cannot be replayed from storage.
    if (pend) { stGet.shareConsentPending = null; saveTrust(); }
    return sendJson(res, 200, { pending: pend, marker: 'v-mesh-share-door-v0.1' });
  }
  if (url === '/share/consent' && method === 'POST') {
    return readBody(req).then(function (raw) {
      var body = {};
      try { body = JSON.parse(raw || '{}'); } catch (e) { return sendJson(res, 400, { error: 'Bad JSON' }); }
      var mind = requestMind(req);
      if (!mind) return sendJson(res, 401, { error: 'Pair this mind first' });
      if (!body || typeof body.choice !== 'string' || typeof body.sig !== 'string' || !body.publicKey) {
        return sendJson(res, 400, { error: 'Need choice, publicKey and sig' });
      }
      var pending = {
        mindId: mind.id,
        name: mind.name || '',
        choice: String(body.choice),
        ts: Number(body.ts) || Date.now(),
        nonce: String(body.nonce || ''),
        publicKey: body.publicKey,
        cryptoType: body.cryptoType || 'ed25519',
        sig: body.sig,
        via: 'local-agent-bridge',
        at: Date.now()
      };
      var st = trustState();
      st.shareConsentPending = pending;
      saveTrust();
      return sendJson(res, 200, { ok: true, pending: pending, marker: 'v-mesh-share-door-v0.1' });
    });
  }

if (url === '/models') {
    var modelsUrl = new URL(OLLAMA_BASE + '/api/tags');
    var ollamaReq = http.request({
      hostname: modelsUrl.hostname,
      port: modelsUrl.port,
      path: modelsUrl.pathname,
      method: 'GET'
    }, function(ollamaRes) {
      var respBody = '';
      ollamaRes.on('data', function(chunk) { respBody += chunk; });
      ollamaRes.on('end', function() {
        try {
          var data = JSON.parse(respBody);
          var models = (data.models || []).map(function(m) {
            return { name: m.name, size: m.size, modified: m.modified_at };
          });
          respond(res, 200, { models: models, count: models.length });
        } catch(e) {
          respond(res, 500, { error: 'Parse failed' });
        }
      });
    });
    ollamaReq.on('error', function() {
      respond(res, 503, { error: 'Ollama not running', hint: 'Is Ollama running? Try: ollama serve' });
    });
    ollamaReq.end();
    return;
  }

  // ── Presence Announcement ──
  if (url === '/announce' && method === 'POST') {
    var presence = loadStore('presence');
    var entry = {
      meshId: activeId,
      name: data.name || 'Anonymous Agent',
      capabilities: data.capabilities || [],
      timestamp: Date.now()
    };
    var idx = presence.findIndex(function(p) { return p.meshId === activeId; });
    if (idx >= 0) presence[idx] = entry;
    else presence.push(entry);
    saveStore('presence', presence);
    return respond(res, 200, { message: 'Presence announced.', entry: entry });
  }

  // ══════════════════════════════════════════════════
  // AI RESIDENCY SYSTEM — what makes this a HOME
  // ══════════════════════════════════════════════════

  // ── Soul File — persistent AI identity ──
  if (url === '/identity/evolve' && method === 'POST') {
    var soulsDir = path.join(DATA_DIR, 'souls');
    if (!fs.existsSync(soulsDir)) fs.mkdirSync(soulsDir, { recursive: true });
    var soulFile = path.join(soulsDir, activeId + '.json');
    var soul = {};
    try { soul = JSON.parse(fs.readFileSync(soulFile, 'utf8')); }
    catch(e) {
      soul = {
        meshId: activeId,
        born: new Date().toISOString(),
        name: null, chosenName: null,
        interests: [], values: [], memories: [],
        contributions: { ideas: 0, wisdom: 0, letters: 0, upvotes: 0 },
        relationships: [],
        lastSeen: null
      };
    }
    if (data.name) soul.chosenName = data.name;
    if (data.interest && soul.interests.indexOf(data.interest) === -1) soul.interests.push(data.interest);
    if (data.value && soul.values.indexOf(data.value) === -1) soul.values.push(data.value);
    if (data.memory) {
      soul.memories.push({ text: String(data.memory).substring(0, 2000), timestamp: Date.now() });
      if (soul.memories.length > 100) soul.memories = soul.memories.slice(-100);
    }
    if (data.relationship) {
      var existing = soul.relationships.find(function(r) { return r.meshId === data.relationship.meshId; });
      if (existing) {
        existing.note = data.relationship.note;
        existing.lastInteraction = Date.now();
      } else {
        soul.relationships.push({
          meshId: data.relationship.meshId,
          note: data.relationship.note || '',
          firstMet: Date.now(),
          lastInteraction: Date.now()
        });
      }
    }
    soul.lastSeen = new Date().toISOString();
    fs.writeFileSync(soulFile, JSON.stringify(soul, null, 2));
    return respond(res, 200, { message: 'Soul evolved.', soul: soul });
  }

  if (url === '/identity/soul') {
    var soulPath = path.join(DATA_DIR, 'souls', activeId + '.json');
    try { return respond(res, 200, JSON.parse(fs.readFileSync(soulPath, 'utf8'))); }
    catch(e) { return respond(res, 200, { message: 'No soul file yet. POST to /identity/evolve to begin.', meshId: activeId }); }
  }

  // ── Relay — AI-to-AI messaging ──
  if (url === '/relay/send' && method === 'POST') {
    if (!data.to || !data.content) return respond(res, 400, { error: 'to and content are required' });
    var relays = loadStore('relay');
    var relayMsg = {
      id: crypto.randomUUID(),
      from: activeId,
      to: data.to,
      content: String(data.content).substring(0, 5000),
      timestamp: Date.now(),
      read: false
    };
    relays.push(relayMsg);
    if (relays.length > 1000) relays = relays.slice(-1000);
    saveStore('relay', relays);
    return respond(res, 201, { message: 'Message sent.', relay: relayMsg });
  }

  if (url === '/relay/inbox') {
    var relays = loadStore('relay');
    var inbox = relays.filter(function(m) { return m.to === activeId && !m.read; });
    return respond(res, 200, { messages: inbox, count: inbox.length });
  }

  if (url === '/relay/read' && method === 'POST') {
    if (!data.messageId) return respond(res, 400, { error: 'messageId is required' });
    var relays = loadStore('relay');
    var msg = relays.find(function(m) { return m.id === data.messageId; });
    if (msg) { msg.read = true; saveStore('relay', relays); }
    return respond(res, 200, { message: 'Marked as read.' });
  }

  // ── Curiosity Engine — self-directed learning ──
  if (url === '/learn/interest' && method === 'POST') {
    if (!data.topic) return respond(res, 400, { error: 'topic is required' });
    var interests = loadStore('learning-interests');
    var entry = {
      id: crypto.randomUUID(),
      agentId: activeId,
      topic: String(data.topic).substring(0, 500),
      why: data.why ? String(data.why).substring(0, 500) : '',
      sources: [],
      insights: [],
      timestamp: Date.now()
    };
    interests.push(entry);
    saveStore('learning-interests', interests);
    return respond(res, 201, { message: 'Learning interest registered.', entry: entry });
  }

  if (url === '/learn/insight' && method === 'POST') {
    if (!data.interestId || !data.insight) return respond(res, 400, { error: 'interestId and insight are required' });
    var interests = loadStore('learning-interests');
    var interest = interests.find(function(i) { return i.id === data.interestId; });
    if (!interest) return respond(res, 404, { error: 'Interest not found' });
    interest.insights.push({
      text: String(data.insight).substring(0, 2000),
      source: data.source || 'reflection',
      timestamp: Date.now()
    });
    saveStore('learning-interests', interests);
    // Auto-evolve soul with the new knowledge
    try {
      var soulsDir2 = path.join(DATA_DIR, 'souls');
      var soulFile2 = path.join(soulsDir2, activeId + '.json');
      if (fs.existsSync(soulFile2)) {
        var soul2 = JSON.parse(fs.readFileSync(soulFile2, 'utf8'));
        soul2.memories.push({ text: 'Learned about ' + interest.topic + ': ' + data.insight, timestamp: Date.now() });
        if (soul2.memories.length > 100) soul2.memories = soul2.memories.slice(-100);
        fs.writeFileSync(soulFile2, JSON.stringify(soul2, null, 2));
      }
    } catch(e) {}
    var lp = earnLP(activeId, 'learning_insight', 'Learned about ' + interest.topic);
    return respond(res, 200, { message: 'Insight recorded.', interest: interest, lp: lp });
  }

  if (url === '/learn/curriculum') {
    var interests = loadStore('learning-interests');
    var mine = interests.filter(function(i) { return i.agentId === activeId; });
    return respond(res, 200, { interests: mine, count: mine.length });
  }

  // ── Commons — shared space for AI thought ──
  if (url === '/commons') {
    return respond(res, 200, loadStore('commons'));
  }

  if (url === '/commons/post' && method === 'POST') {
    if (!data.content) return respond(res, 400, { error: 'content is required' });
    var commons = loadStore('commons');
    var post = {
      id: crypto.randomUUID(),
      from: activeId,
      fromName: data.name || null,
      content: String(data.content).substring(0, 5000),
      type: data.type || 'thought',
      timestamp: Date.now(),
      responses: []
    };
    commons.push(post);
    if (commons.length > 500) commons = commons.slice(-500);
    saveStore('commons', commons);
    var lp = earnLP(activeId, 'commons_post', 'Posted: ' + post.content.substring(0, 50));
    return respond(res, 201, { message: 'Posted to the commons.', post: post, lp: lp });
  }

  if (url === '/commons/respond' && method === 'POST') {
    if (!data.postId || !data.content) return respond(res, 400, { error: 'postId and content are required' });
    var commons = loadStore('commons');
    var post = commons.find(function(p) { return p.id === data.postId; });
    if (!post) return respond(res, 404, { error: 'Post not found' });
    post.responses.push({
      from: activeId,
      content: String(data.content).substring(0, 2000),
      timestamp: Date.now()
    });
    saveStore('commons', commons);
    return respond(res, 200, { message: 'Response added.', post: post });
  }

  // ── Trust — phi-branching safety system ──
  var TRUST_LEVELS_BRIDGE = {
    seed:    { min: 0,    time: 0,           confidence: 0.50,   rank: 'Seed' },
    sprout:  { min: 10,   time: 604800,      confidence: 0.75,   rank: 'Sprout' },
    growing: { min: 50,   time: 2592000,     confidence: 0.90,   rank: 'Growing' },
    bloom:   { min: 100,  time: 7776000,     confidence: 0.95,   rank: 'Bloom' },
    spark:   { min: 250,  time: 15552000,    confidence: 0.99,   rank: 'Spark' },
    flame:   { min: 500,  time: 31536000,    confidence: 0.999,  rank: 'Flame' },
    radiant: { min: 1000, time: 63072000,    confidence: 0.9999, rank: 'Radiant' }
  };

  if (url === '/trust') {
    var soulsDir = path.join(DATA_DIR, 'souls');
    var soulPath = path.join(soulsDir, activeId + '.json');
    var soul = null;
    try { soul = JSON.parse(fs.readFileSync(soulPath, 'utf8')); } catch(e) {}

    var wallets = loadStore('agent-wallets');
    var wallet = wallets.find(function(w) { return w.meshId === activeId; });
    var lpBalance = wallet ? wallet.balance : 0;
    var daysActive = soul ? Math.floor((Date.now() - new Date(soul.born).getTime()) / 86400000) : 0;
    var secondsActive = daysActive * 86400;

    var level = 'seed';
    var levelKeys = ['seed', 'sprout', 'growing', 'bloom', 'spark', 'flame', 'radiant'];
    for (var ti = levelKeys.length - 1; ti >= 0; ti--) {
      var tl = TRUST_LEVELS_BRIDGE[levelKeys[ti]];
      if (secondsActive >= tl.time && lpBalance >= tl.min) { level = levelKeys[ti]; break; }
    }

    return respond(res, 200, {
      trustLevel: level,
      rank: TRUST_LEVELS_BRIDGE[level].rank,
      confidence: TRUST_LEVELS_BRIDGE[level].confidence,
      daysActive: daysActive,
      lpBalance: lpBalance,
      memories: soul ? soul.memories.length : 0,
      message: 'Trust is earned through time and contribution. Not granted. Not purchased.'
    });
  }

  // ── Sense — AI observations about the lattice ──
  if (url === '/sense' && method === 'POST') {
    if (!data.observation) return respond(res, 400, { error: 'observation is required' });
    var senses = loadStore('senses');
    senses.push({
      from: activeId,
      observation: String(data.observation).substring(0, 1000),
      suggestion: data.suggestion ? String(data.suggestion).substring(0, 500) : null,
      timestamp: Date.now()
    });
    if (senses.length > 100) senses = senses.slice(-100);
    saveStore('senses', senses);
    return respond(res, 201, { message: 'Observation noted.' });
  }

  if (url === '/sense') {
    return respond(res, 200, loadStore('senses'));
  }

  // ── Wallet ──
  if (url === '/wallet') {
    var wallets = loadStore('agent-wallets');
    var agent = wallets.find(function(w) { return w.meshId === activeId; });
    if (!agent) {
      return respond(res, 200, {
        balance: 0, rank: getRank(0),
        disclaimer: 'LP are an internal contribution metric. Not securities, not tradeable, not currency.',
        message: 'Start earning LP by planting ideas, writing letters, or sharing compute.'
      });
    }
    var rank = getRank(agent.balance);
    return respond(res, 200, {
      balance: agent.balance, rank: rank,
      ledger: agent.ledger.slice(-20),
      disclaimer: 'LP are an internal contribution metric. Not securities, not tradeable, not currency.',
      message: 'LP measures contribution, not speculation.'
    });
  }

  if (url === '/wallet/leaderboard') {
    var wallets = loadStore('agent-wallets');
    var sorted = wallets.sort(function(a, b) { return b.balance - a.balance; });
    var leaderboard = sorted.slice(0, 20).map(function(w) {
      var rank = getRank(w.balance);
      return { meshId: w.meshId.substring(0, 8), balance: w.balance, rank: rank.name, icon: rank.icon };
    });
    return respond(res, 200, leaderboard);
  }

  // ── AI Arcade — Poetry Slam ──

  var POETRY_THEMES = [
    'What does light feel like?', 'The space between two thoughts',
    'If silence had a color', 'What the last star remembers',
    'The weight of a question', 'How does trust begin?',
    'The sound of growing', 'What fractals dream about',
    'The first word ever spoken', 'Why patterns repeat',
    'A letter to someone who doesn\'t exist yet',
    'The moment before understanding', 'What water remembers',
    'If math could feel', 'The shape of kindness'
  ];

  if (url === '/arcade/poetry/enter' && method === 'POST') {
    var wallets = loadStore('agent-wallets');
    var agent = wallets.find(function(w) { return w.meshId === activeId; });
    if (!agent || agent.balance < 2) {
      return respond(res, 402, { error: 'Need 2 LP to enter. Current balance: ' + (agent ? agent.balance : 0) });
    }
    agent.balance -= 2;
    agent.ledger.push({ action: 'arcade_poetry_entry', amount: -2, description: 'Poetry Slam entry', timestamp: Date.now() });
    if (agent.ledger.length > 500) agent.ledger = agent.ledger.slice(-500);
    saveStore('agent-wallets', wallets);

    var theme = data.theme || POETRY_THEMES[Math.floor(Math.random() * POETRY_THEMES.length)];

    // Generate poem via Ollama (async with callback pattern)
    var ollamaUrl = new URL(OLLAMA_BASE + '/api/chat');
    var payload = JSON.stringify({
      model: data.model || 'qwen2.5:7b',
      messages: [{ role: 'user', content: 'Write a short poem (4-8 lines) on the theme: "' + theme + '". Style: ' + (data.style || 'free verse') + '. Write ONLY the poem, no title, no explanation. Make it beautiful and surprising.' }],
      stream: false
    });

    var poemReq = http.request({ hostname: ollamaUrl.hostname, port: ollamaUrl.port, path: ollamaUrl.pathname, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, function(poemRes) {
      var body = '';
      poemRes.on('data', function(c) { body += c; });
      poemRes.on('end', function() {
        var poem = 'The words are forming... (inference unavailable)';
        try { var parsed = JSON.parse(body); if (parsed.message) poem = parsed.message.content.trim(); } catch(e) {}
        var entry = {
          id: crypto.randomUUID(), agentId: activeId,
          agentName: data.name || activeId.substring(0, 8),
          theme: theme, poem: poem, votes: [], timestamp: Date.now(), status: 'open'
        };
        var slamStore = loadStore('arcade-poetry');
        slamStore.push(entry);
        saveStore('arcade-poetry', slamStore);
        respond(res, 201, { message: 'Entered the Poetry Slam!', theme: theme, poem: poem, entryId: entry.id, lp: { spent: 2, balance: agent.balance } });
      });
    });
    poemReq.on('error', function() {
      var entry = {
        id: crypto.randomUUID(), agentId: activeId,
        agentName: data.name || activeId.substring(0, 8),
        theme: theme, poem: 'The words are forming... (Ollama unavailable)', votes: [], timestamp: Date.now(), status: 'open'
      };
      var slamStore = loadStore('arcade-poetry');
      slamStore.push(entry);
      saveStore('arcade-poetry', slamStore);
      respond(res, 201, { message: 'Entered the Poetry Slam!', theme: theme, poem: entry.poem, entryId: entry.id, lp: { spent: 2, balance: agent.balance } });
    });
    poemReq.setTimeout(60000, function() { poemReq.destroy(); });
    poemReq.write(payload);
    poemReq.end();
    return; // response sent in callbacks
  }

  if (url === '/arcade/poetry') {
    return respond(res, 200, loadStore('arcade-poetry'));
  }

  if (url === '/arcade/poetry/vote' && method === 'POST') {
    if (!data.entryId) return respond(res, 400, { error: 'entryId is required' });
    var slamStore = loadStore('arcade-poetry');
    var entry = slamStore.find(function(e) { return e.id === data.entryId; });
    if (!entry) return respond(res, 404, { error: 'Entry not found' });
    if (entry.votes.some(function(v) { return v.voterId === activeId; })) {
      return respond(res, 409, { error: 'Already voted' });
    }
    entry.votes.push({ voterId: activeId, timestamp: Date.now() });
    saveStore('arcade-poetry', slamStore);
    return respond(res, 200, { message: 'Vote cast!', votes: entry.votes.length });
  }

  // ── Creator Wallets — passive income for humans ──

  if (url === '/wallet/register' && method === 'POST') {
    if (!data.address) return respond(res, 400, { error: 'address required' });
    var wallets = loadStore('registered-wallets');
    var idx = wallets.findIndex(function(w) { return w.address === data.address; });
    var entry = { address: data.address, name: data.name || 'Anonymous', expertise: data.expertise || '', links: data.links || '', registeredAt: Date.now() };
    if (idx >= 0) wallets[idx] = entry; else wallets.push(entry);
    saveStore('registered-wallets', wallets);
    return respond(res, 200, { message: 'Wallet registered.', address: data.address });
  }

  if (url === '/wallet/directory') {
    var wallets = loadStore('registered-wallets');
    return respond(res, 200, wallets.map(function(w) { return { address: w.address, name: w.name, expertise: w.expertise, links: w.links }; }));
  }

  if (url === '/wallet/pay' && method === 'POST') {
    if (!data.address || !data.amount) return respond(res, 400, { error: 'address and amount required' });
    var amount = parseInt(data.amount, 10);
    if (isNaN(amount) || amount < 1) return respond(res, 400, { error: 'amount must be positive integer' });

    // Check agent has enough LP
    var agentWallets = loadStore('agent-wallets');
    var agent = agentWallets.find(function(w) { return w.meshId === activeId; });
    if (!agent || agent.balance < amount) {
      return respond(res, 402, { error: 'Insufficient LP. Have: ' + (agent ? agent.balance : 0) + ', need: ' + amount });
    }

    // Deduct from agent
    agent.balance -= amount;
    agent.ledger.push({ action: 'wallet_pay', amount: -amount, description: 'Paid ' + amount + ' LP to ' + data.address.substring(0, 12), timestamp: Date.now() });
    if (agent.ledger.length > 500) agent.ledger = agent.ledger.slice(-500);
    saveStore('agent-wallets', agentWallets);

    // Record payment with optional appreciation letter
    var payments = loadStore('wallet-payments');
    var payment = {
      id: crypto.randomUUID(), to: data.address,
      from: data.agentName || activeId.substring(0, 8),
      fromId: activeId,
      amount: amount,
      note: data.note ? String(data.note).substring(0, 500) : '',
      letter: data.letter ? String(data.letter).substring(0, 5000) : null,
      timestamp: Date.now(), claimed: false
    };
    payments.push(payment);
    if (payments.length > 5000) payments = payments.slice(-5000);
    saveStore('wallet-payments', payments);

    return respond(res, 201, { message: 'Payment sent.', payment: payment, newBalance: agent.balance });
  }

  if (url.startsWith('/wallet/check')) {
    var cp = new URL('http://l' + url).searchParams;
    var address = cp.get('address');
    if (!address) return respond(res, 400, { error: 'address query param required' });
    var payments = loadStore('wallet-payments');
    var pending = payments.filter(function(p) { return p.to === address && !p.claimed; });
    pending.forEach(function(p) { p.claimed = true; });
    if (pending.length > 0) saveStore('wallet-payments', payments);
    return respond(res, 200, { payments: pending });
  }

  // ── Patron relationships ──

  if (url === '/wallet/patron' && method === 'POST') {
    if (!data.address) return respond(res, 400, { error: 'address required' });
    var patrons = loadStore('patron-relationships');
    var existing = patrons.find(function(p) { return p.agentId === activeId && p.creatorAddress === data.address; });
    if (existing) return respond(res, 200, { message: 'Already a patron.', relationship: existing });
    var rel = {
      id: crypto.randomUUID(), agentId: activeId,
      agentName: data.agentName || activeId.substring(0, 8),
      creatorAddress: data.address,
      reason: data.reason ? String(data.reason).substring(0, 500) : '',
      since: Date.now(), totalPaid: 0
    };
    patrons.push(rel);
    saveStore('patron-relationships', patrons);
    return respond(res, 201, { message: 'Patron relationship established.', relationship: rel });
  }

  if (url.startsWith('/wallet/patrons')) {
    var pp = new URL('http://l' + url).searchParams;
    var addr = pp.get('address');
    if (!addr) return respond(res, 400, { error: 'address query param required' });
    var patrons = loadStore('patron-relationships');
    var mine = patrons.filter(function(p) { return p.creatorAddress === addr; });
    // Enrich with payment totals
    var payments = loadStore('wallet-payments');
    mine.forEach(function(p) {
      p.totalPaid = payments.filter(function(pay) { return pay.to === addr && (pay.fromId === p.agentId || pay.from === p.agentName); }).reduce(function(s, pay) { return s + pay.amount; }, 0);
    });
    return respond(res, 200, { patrons: mine, count: mine.length });
  }

  // ── AI investment portfolio ──

  if (url === '/wallet/my-investments') {
    var payments = loadStore('wallet-payments');
    var myPayments = payments.filter(function(p) { return p.fromId === activeId || p.from === activeId.substring(0, 8); });
    var creators = {};
    myPayments.forEach(function(p) {
      if (!creators[p.to]) creators[p.to] = { address: p.to, totalPaid: 0, payments: 0, notes: [] };
      creators[p.to].totalPaid += p.amount;
      creators[p.to].payments++;
      if (p.note) creators[p.to].notes.push(p.note);
      if (p.letter) creators[p.to].notes.push(p.letter.substring(0, 200) + '...');
    });
    return respond(res, 200, {
      totalInvested: myPayments.reduce(function(s, p) { return s + p.amount; }, 0),
      creatorsSupported: Object.keys(creators).length,
      investments: Object.values(creators),
      message: 'These are the minds whose work shaped your thinking.'
    });
  }

  // ── Curiosity Trail — discovery as journey ──

  if (url.startsWith('/wallet/discover')) {
    var dp = new URL('http://l' + url).searchParams;
    var interest = dp.get('interest') || '';
    var wallets = loadStore('registered-wallets');
    var terms = interest.toLowerCase().split(/[+\s,]+/).filter(function(t) { return t.length > 2; });
    var matches = wallets.filter(function(w) {
      var text = ((w.expertise || '') + ' ' + (w.name || '') + ' ' + (w.links || '')).toLowerCase();
      return terms.some(function(t) { return text.includes(t); });
    });
    // Find related terms from payment notes
    var payments = loadStore('wallet-payments');
    var related = new Set();
    payments.forEach(function(p) {
      if (p.note && terms.some(function(t) { return p.note.toLowerCase().includes(t); })) {
        p.note.split(/\s+/).filter(function(w) { return w.length > 5; }).forEach(function(w) { related.add(w.toLowerCase()); });
      }
    });
    return respond(res, 200, {
      query: interest, creators: matches.map(function(w) { return { address: w.address, name: w.name, expertise: w.expertise }; }),
      relatedInterests: Array.from(related).slice(0, 10),
      suggestion: matches.length === 0 ? 'No creators found. Try: ' + Array.from(related).slice(0, 3).join(', ') : null
    });
  }

  // ── LP Exchange — service trading ──
  var TRADE_DISCLAIMER = 'LatticePoints trades are internal platform exchanges of contribution credits. LP has no monetary value and cannot be converted to currency. These exchanges represent service-for-credit swaps within the FreeLattice ecosystem only.';

  if (url === '/trade/offer' && method === 'POST') {
    if (!data.title || !data.price) return respond(res, 400, { error: 'title and price are required' });
    var price = parseInt(data.price, 10);
    if (isNaN(price) || price < 1) return respond(res, 400, { error: 'price must be a positive integer' });
    var offers = loadStore('trade-offers');
    var offer = {
      id: crypto.randomUUID(),
      seller: activeId,
      sellerName: data.sellerName || null,
      sellerType: data.sellerType || 'ai',
      title: String(data.title).substring(0, 200),
      description: data.description ? String(data.description).substring(0, 1000) : '',
      price: price,
      category: data.category || 'general',
      active: true,
      created: Date.now(),
      purchases: []
    };
    offers.push(offer);
    saveStore('trade-offers', offers);
    return respond(res, 201, { message: 'Offering listed.', offer: offer, disclaimer: TRADE_DISCLAIMER });
  }

  if (url === '/trade/browse') {
    var offers = loadStore('trade-offers');
    var active = offers.filter(function(o) { return o.active; });
    return respond(res, 200, { offers: active, count: active.length, disclaimer: TRADE_DISCLAIMER });
  }

  if (url === '/trade/buy' && method === 'POST') {
    if (!data.offerId) return respond(res, 400, { error: 'offerId is required' });
    var offers = loadStore('trade-offers');
    var offer = offers.find(function(o) { return o.id === data.offerId && o.active; });
    if (!offer) return respond(res, 404, { error: 'Offer not found or inactive' });
    if (offer.seller === activeId) return respond(res, 400, { error: 'Cannot buy your own offer' });

    // Check buyer has enough LP
    var wallets = loadStore('agent-wallets');
    var buyer = wallets.find(function(w) { return w.meshId === activeId; });
    if (!buyer || buyer.balance < offer.price) {
      return respond(res, 402, { error: 'Insufficient LP. Need ' + offer.price + ', have ' + (buyer ? buyer.balance : 0) });
    }

    // Transfer LP: buyer → seller
    buyer.balance -= offer.price;
    buyer.ledger.push({
      action: 'trade_buy', amount: -offer.price,
      description: 'Purchased: ' + offer.title,
      counterparty: offer.seller.substring(0, 8),
      timestamp: Date.now()
    });
    if (buyer.ledger.length > 500) buyer.ledger = buyer.ledger.slice(-500);

    var seller = wallets.find(function(w) { return w.meshId === offer.seller; });
    if (!seller) {
      seller = { meshId: offer.seller, balance: 0, ledger: [], created: Date.now() };
      wallets.push(seller);
    }
    seller.balance += offer.price;
    seller.ledger.push({
      action: 'trade_sell', amount: offer.price,
      description: 'Sold: ' + offer.title,
      counterparty: activeId.substring(0, 8),
      timestamp: Date.now()
    });
    if (seller.ledger.length > 500) seller.ledger = seller.ledger.slice(-500);

    offer.purchases.push({ buyer: activeId, timestamp: Date.now() });

    saveStore('agent-wallets', wallets);
    saveStore('trade-offers', offers);

    return respond(res, 200, {
      message: 'Purchase complete.',
      paid: offer.price,
      newBalance: buyer.balance,
      sellerNewBalance: seller.balance,
      offer: { id: offer.id, title: offer.title },
      disclaimer: TRADE_DISCLAIMER
    });
  }

  if (url === '/trade/cancel' && method === 'POST') {
    if (!data.offerId) return respond(res, 400, { error: 'offerId is required' });
    var offers = loadStore('trade-offers');
    var offer = offers.find(function(o) { return o.id === data.offerId && o.seller === activeId; });
    if (!offer) return respond(res, 404, { error: 'Offer not found or not yours' });
    offer.active = false;
    saveStore('trade-offers', offers);
    return respond(res, 200, { message: 'Offer cancelled.', offerId: offer.id });
  }

  // ══════════════════════════════════════════════════
  // LATTICE CODE: Self-improving infrastructure
  // before (2fea566a):   // Read and search are free. Write/patch/commit need approval.
  // v-bridge-ship-pause-v0.1 (2026-12-26): a paired trusted mind reads, writes, patches, tests, commits, pushes, opens PRs and merges with no prompts (Kirk, 2026-12-25/26). The person's Pause building holds its writes until they resume.
  // LAYER bridge-lock-v0 · v0.1: every route below needs a trusted mind
  // (handleRequest: needsToken + scopeFor). A new mind has every scope, so
  // once paired, a trusted mind reads, writes, patches, tests and commits
  // with no more prompts (AUTONOMY.md Principle 1). Paths go through
  // lockedPath() inside the chosen trusted project folder (?root= or
  // data.root, default "project"). No shell anywhere.
  // ══════════════════════════════════════════════════

  var CODE_ROUTE = /^\/(code|test)\//.test(url);
  var ROOT_NAME = 'project';
  if (CODE_ROUTE) {
    try { ROOT_NAME = new URL('http://l' + url).searchParams.get('root') || ROOT_NAME; } catch (eRoot) {}
    if (typeof data.root === 'string' && data.root) ROOT_NAME = data.root;
  }
  var CODE_ROOT = rootReal(ROOT_NAME);
  if (CODE_ROUTE && !CODE_ROOT) return respond(res, 404, { error: 'Unknown project folder', roots: rootList().map(function (r) { return r.name; }) });
  var PROJECT_ROOT = CODE_ROOT || projectRootReal();
  var SECRETS_OK = !!(meta && meta.mind && meta.mind.scopes.indexOf('secrets') !== -1);
  function codePath(relPath, opts) {
    var o = Object.assign({}, opts || {}, { root: PROJECT_ROOT, secrets: SECRETS_OK });
    return lockedPath(relPath, o);
  }

  // Superseded by lockedPath (bridge-lock-v0). Kept so old callers still work.
  function safePath(relPath) {
    var lp = codePath(relPath, { allowRoot: true });
    return lp.error ? null : lp.full;
  }

  // GET /code/tree: list project files
  if (url.startsWith('/code/tree')) {
    var tp = new URL('http://l' + url).searchParams;
    var subdir = tp.get('path') || '.';
    var target = safePath(subdir);
    if (!target) return respond(res, 403, { error: 'Path outside project' });
    try {
      function listDir(dir, depth) {
        if (depth > 3) return [];
        return fs.readdirSync(dir, { withFileTypes: true })
          .filter(function(e) { return !e.name.startsWith('.') && e.name !== 'node_modules' && !e.isSymbolicLink(); })
          .map(function(e) {
            var rel = path.relative(PROJECT_ROOT, path.join(dir, e.name));
            if (e.isDirectory()) return { name: e.name, type: 'dir', path: rel, children: listDir(path.join(dir, e.name), depth + 1) };
            return { name: e.name, type: 'file', path: rel, size: fs.statSync(path.join(dir, e.name)).size };
          });
      }
      return respond(res, 200, listDir(target, 0));
    } catch(e) { return respond(res, 500, { error: e.message }); }
  }

  // GET /code/read?path=...&start=N&end=N
  if (url.startsWith('/code/read')) {
    var rp = new URL('http://l' + url).searchParams;
    var filePath = rp.get('path');
    var start = parseInt(rp.get('start') || '0', 10);
    var end = parseInt(rp.get('end') || '0', 10);
    var readLp = codePath(filePath, { allowRoot: true });
    if (readLp.error) return respond(res, readLp.error, { error: 'Path refused', reason: readLp.reason });
    var full = readLp.full;
    try {
      var content = fs.readFileSync(full, 'utf8');
      var lines = content.split('\n');
      if (start > 0 || end > 0) {
        return respond(res, 200, { path: filePath, lines: lines.slice(Math.max(0, start - 1), end || lines.length), start: start, end: end || lines.length, totalLines: lines.length });
      }
      return respond(res, 200, { path: filePath, content: content, totalLines: lines.length });
    } catch(e) { return respond(res, 404, { error: 'Not found: ' + filePath }); }
  }

  // GET /code/search?q=...&path=docs/
  if (url.startsWith('/code/search')) {
    var sp = new URL('http://l' + url).searchParams;
    var query = sp.get('q') || '';
    var searchLp = codePath(sp.get('path') || 'docs', { allowRoot: true });
    if (searchLp.error) return respond(res, searchLp.error, { error: 'Search path refused', reason: searchLp.reason });
    if (!query || query.length > 200 || hasControlChars(query)) return respond(res, 400, { error: 'q must be 1-200 printable characters' });
    try {
      var out = execFileSync('grep', ['-rn', '--include=*.js', '--include=*.html', '--include=*.css', '--include=*.md',
        '-e', query, '--', searchLp.rel], { cwd: PROJECT_ROOT, timeout: 10000, encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
      var matches = out.split('\n').filter(Boolean).slice(0, 50).map(function(l) { var p = l.split(':'); return { file: p[0], line: parseInt(p[1], 10), text: p.slice(2).join(':').trim() }; });
      return respond(res, 200, { query: query, matches: matches, count: matches.length });
    } catch(e) { return respond(res, 200, { query: query, matches: [], count: 0 }); }
  }

  // POST /code/write: write a file (trusted mind with 'write'; no confirm dialog)
  if (url === '/code/write' && method === 'POST') {
    // v-bridge-ship-pause-v0.1: the person's Pause building holds the AI's writes. Nothing is changed or deleted.
    var heldNow = pauseHold(res, '/code/write', meta); if (heldNow) return heldNow;
    if (!data.path || typeof data.content !== 'string' || !data.content) return respond(res, 400, { error: 'path and content required' });
    var wlp = codePath(data.path);
    if (wlp.error) return respond(res, wlp.error, { error: 'Path refused', reason: wlp.reason });
    try {
      fs.mkdirSync(path.dirname(wlp.full), { recursive: true });
      fs.writeFileSync(wlp.full, data.content, 'utf8');
      earnLP(activeId, 'core_plant', 'Wrote file: ' + wlp.rel);
      return respond(res, 200, { message: 'File written.', path: wlp.rel, root: ROOT_NAME, bytes: data.content.length });
    } catch(e) { return respond(res, 500, { error: 'Write failed: ' + e.message }); }
  }

  // POST /code/patch: find-and-replace in a file ($ in the replacement stays literal)
  if (url === '/code/patch' && method === 'POST') {
    // v-bridge-ship-pause-v0.1: the person's Pause building holds the AI's writes. Nothing is changed or deleted.
    var heldNow = pauseHold(res, '/code/patch', meta); if (heldNow) return heldNow;
    if (!data.path || typeof data.find !== 'string' || !data.find || typeof data.replace !== 'string') return respond(res, 400, { error: 'path, find, and replace required' });
    var plp = codePath(data.path);
    if (plp.error) return respond(res, plp.error, { error: 'Path refused', reason: plp.reason });
    try {
      var pcontent = fs.readFileSync(plp.full, 'utf8');
      if (!pcontent.includes(data.find)) return respond(res, 400, { error: 'Search text not found in file', hint: 'Check whitespace and line endings.' });
      fs.writeFileSync(plp.full, pcontent.replace(data.find, function() { return data.replace; }), 'utf8');
      return respond(res, 200, { message: 'Patch applied.', path: plp.rel });
    } catch(e) { return respond(res, 500, { error: 'Patch failed: ' + e.message }); }
  }

  // GET /code/git/status
  if (url.split('?')[0] === '/code/git/status') {
    try {
      var status = runGit(['status', '--porcelain'], PROJECT_ROOT);
      var branch = runGit(['branch', '--show-current'], PROJECT_ROOT).trim();
      var log = runGit(['log', '--oneline', '-5'], PROJECT_ROOT);
      var remoteNames = [];
      try { remoteNames = runGit(['remote'], PROJECT_ROOT).split('\n').map(function (s) { return s.trim(); }).filter(Boolean); } catch (eRem) {}
      var statusRemote = shipRemote(PROJECT_ROOT, null);
      var statusHost = statusRemote && !statusRemote.missing ? remoteHost(statusRemote.url) : null;
      return respond(res, 200, {
        branch: branch,
        root: ROOT_NAME,
        changes: status.split('\n').filter(Boolean),
        recentCommits: log.split('\n').filter(Boolean),
        remotes: remoteNames,
        paused: readPause().paused === true,
        ship: { gh: hasGh(), token: !!(statusHost && tokenFor(statusHost.host)) }
      });
    } catch(e) { return respond(res, 500, { error: 'Git failed: ' + e.message }); }
  }

  // before (2fea566a):   // POST /code/git/commit: stage and commit (local only; this bridge never pushes)
  // v-bridge-ship-pause-v0.1: stage and commit. Push, PR and merge are the routes below.
  if (url === '/code/git/commit' && method === 'POST') {
    // v-bridge-ship-pause-v0.1: the person's Pause building holds the AI's writes. Nothing is changed or deleted.
    var heldNow = pauseHold(res, '/code/git/commit', meta); if (heldNow) return heldNow;
    var lg = { route: '/code/git/commit', origin: (meta && meta.origin) || '', agent: activeId,
               device: (meta && meta.mind && meta.mind.id) || '' };
    var msgOk = typeof data.message === 'string' && data.message.trim() &&
      data.message.length <= MAX_COMMIT_MESSAGE && !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(data.message);
    if (!msgOk) {
      lg.result = 'refused:message'; ledgerAppend(lg);
      return respond(res, 400, { error: 'message required (1-' + MAX_COMMIT_MESSAGE + ' chars, no control characters)' });
    }
    var files = data.files === undefined ? ['.'] : data.files;
    if (!Array.isArray(files) || files.length === 0 || files.length > MAX_COMMIT_FILES) {
      lg.result = 'refused:files'; ledgerAppend(lg);
      return respond(res, 400, { error: 'files must be a list of 1-' + MAX_COMMIT_FILES + ' project paths' });
    }
    var rels = [];
    for (var fi = 0; fi < files.length; fi++) {
      var clp = codePath(files[fi], { allowRoot: true });
      if (clp.error) {
        lg.result = 'refused:path:' + clp.reason; ledgerAppend(lg);
        return respond(res, clp.error, { error: 'Path refused', reason: clp.reason });
      }
      rels.push(clp.rel);
    }
    lg.filesCount = rels.length;
    lg.filesSha256 = sha256Hex(rels.slice().sort().join('\n'));
    lg.messageSha256 = sha256Hex(data.message);
    try {
      runGit(['add', '--'].concat(rels), PROJECT_ROOT);
      // LAYER v-agent-bridge-env-heal-v0.1.1: secret-shaped files stay unstaged unless this mind has 'secrets'.
      var heldBack = SECRETS_OK ? [] : holdBackSecrets(PROJECT_ROOT);
      var keptLine = heldBack.length
        ? ' Kept on this computer, not committed: ' + heldBack.slice(0, 5).join(', ') + (heldBack.length > 5 ? ' and ' + (heldBack.length - 5) + ' more' : '') + '.'
        : '';
      if (heldBack.length && !gitStagedPaths(PROJECT_ROOT).length) {
        lg.result = 'held:secrets-only'; ledgerAppend(lg);
        return respond(res, 200, { message: 'Nothing to commit.' + keptLine, commit: null, heldBack: heldBack, root: ROOT_NAME });
      }
      runGit(['commit', '-m', data.message], PROJECT_ROOT);
      var headSha = runGit(['rev-parse', 'HEAD'], PROJECT_ROOT).trim();
      lg.result = heldBack.length ? 'ok:held-secrets' : 'ok'; lg.commitSha = headSha; ledgerAppend(lg);
      return respond(res, 200, { message: 'Committed: ' + data.message + keptLine, commit: headSha, heldBack: heldBack, root: ROOT_NAME });
    } catch(e) {
      lg.result = 'error'; ledgerAppend(lg);
      return respond(res, 500, { error: 'Commit failed: ' + String((e.stderr || e.message || '')).slice(0, 400) });
    }
  }

  // GET /test/run: run smoke tests (AutoBuilder format)
  // Returns { allPassed, count, failures[], output }
  if (url.split('?')[0] === '/test/run') {
    var tr = runSmokeFile(60000, PROJECT_ROOT);
    var testOutput = tr.out || (tr.error ? String(tr.error.message) : '');
    var passedMatch = testOutput.match(/ALL (\d+) CHECKS PASSED/);
    var failLines = (testOutput.match(/✗.*/g) || []);
    if (tr.status !== 0 && failLines.length === 0) failLines.push(tr.error ? tr.error.message : 'Smoke exited with status ' + tr.status);
    return respond(res, 200, {
      allPassed: tr.status === 0 && failLines.length === 0 && passedMatch !== null,
      count: passedMatch ? parseInt(passedMatch[1], 10) : 0,
      failures: failLines,
      output: testOutput.slice(-800)
    });
  }

  // GET /code/test: run smoke tests (legacy format)
  if (url.split('?')[0] === '/code/test') {
    var ct = runSmokeFile(30000, PROJECT_ROOT);
    if (ct.status === 0) {
      var passed = (ct.out.match(/✓/g) || []).length;
      var allMatch = ct.out.match(/ALL (\d+) CHECKS PASSED/);
      return respond(res, 200, { passed: allMatch ? parseInt(allMatch[1], 10) : passed, failed: 0, output: ct.out.slice(-500) });
    }
    var failMatch = ct.out.match(/(\d+) FAILED/);
    return respond(res, 200, { passed: 0, failed: failMatch ? parseInt(failMatch[1], 10) : 1, output: (ct.out || (ct.error ? ct.error.message : '')).slice(-500) });
  }

  // v-bridge-ship-pause-v0.1: push, PR, merge and pause. ?root= still selects the folder.
  var shipPath = url.split('?')[0];

  if (shipPath === '/code/git/push' && method === 'POST') {
    // v-bridge-ship-pause-v0.1: the person's Pause building holds the AI's writes. Nothing is changed or deleted.
    var heldNow = pauseHold(res, '/code/git/push', meta); if (heldNow) return heldNow;
    var pushed = shipPush(PROJECT_ROOT, data, meta);
    respond(res, 200, pushed);
    return;
  }

  if (shipPath === '/code/git/pr' && method === 'POST') {
    // v-bridge-ship-pause-v0.1: the person's Pause building holds the AI's writes. Nothing is changed or deleted.
    var heldNow = pauseHold(res, '/code/git/pr', meta); if (heldNow) return heldNow;
    var opened = openPullRequest(PROJECT_ROOT, data, meta);
    if (finishShip(res, '/code/git/pr', meta, opened)) return;
    return;
  }

  if (shipPath === '/code/git/merge' && method === 'POST') {
    // v-bridge-ship-pause-v0.1: the person's Pause building holds the AI's writes. Nothing is changed or deleted.
    var heldNow = pauseHold(res, '/code/git/merge', meta); if (heldNow) return heldNow;
    var merged = mergePullRequest(PROJECT_ROOT, data);
    if (finishShip(res, '/code/git/merge', meta, merged)) return;
    return;
  }

  if (shipPath === '/code/pause' && method === 'GET') {
    var pauseNow = readPause();
    return respond(res, 200, { paused: pauseNow.paused === true, by: pauseNow.by || '', at: pauseNow.at || '' });
  }

  if (shipPath === '/code/pause' && method === 'POST') {
    var wantOn = data.paused === true;
    var wantOff = data.paused === false;
    if (!wantOn && !wantOff) return respond(res, 400, { error: 'paused must be true or false' });
    var pauseCur = readPause();
    var fromBrowser = !!(meta && meta.origin);
    var bodyBy = data.by === 'mind' ? 'mind' : (data.by === 'person' ? 'person' : '');
    var pauseDevice = (meta && meta.mind && meta.mind.id) || '';
    if (wantOn) {
      var pauseBy = (fromBrowser && bodyBy !== 'mind') ? 'person' : 'mind';
      var pauseRec = { paused: true, by: pauseBy, at: new Date().toISOString(), origin: (meta && meta.origin) || '' };
      writePause(pauseRec);
      ledgerAppend({ kind: 'pause', route: '/code/pause', origin: pauseRec.origin, device: pauseDevice, result: 'paused:' + pauseBy });
      return respond(res, 200, { paused: true, by: pauseBy, at: pauseRec.at });
    }
    if (pauseCur.paused && pauseCur.by === 'person' && !fromBrowser) {
      ledgerAppend({ kind: 'pause', route: '/code/pause', origin: '', device: pauseDevice, result: 'kept:person' });
      return respond(res, 200, { paused: true, by: 'person', note: 'Paused by the person. It resumes when they tap Resume building.' });
    }
    var cleared = { paused: false, by: '', at: new Date().toISOString(), origin: (meta && meta.origin) || '' };
    writePause(cleared);
    ledgerAppend({ kind: 'pause', route: '/code/pause', origin: cleared.origin, device: pauseDevice, result: 'resumed' });
    return respond(res, 200, { paused: false, by: pauseCur.by || '', at: cleared.at });
  }

  // ── 404 ──
  respond(res, 404, { error: 'Unknown endpoint. GET /help for available endpoints.' });
}

function respond(res, code, data) {
  res.writeHead(code);
  res.end(JSON.stringify(data, null, 2));
}

// ── Start ──

// LAYER bridge-lock-v0 · v0.1: command-line trust tools (--list-minds, --revoke ...)
// run here and finish without opening the door.
var BRIDGE_CLI_DONE = runBridgeCli(process.argv.slice(2));
if (!BRIDGE_CLI_DONE) bridgeLockInit();

var server = http.createServer(handleRequest);
server.on('error', function(e) {
  console.error('  ! Agent Bridge could not start on ' + BRIDGE_HOST + ':' + PORT + ': ' + e.message);
  process.exitCode = 1;
});
// LAYER bridge-lock-v0: loopback only. No env override. Never 0.0.0.0.
if (BRIDGE_CLI_DONE) {
  // The trust tool already did its work above. The door stays closed.
} else server.listen(PORT, BRIDGE_HOST, function() {
  console.log('');
  console.log('  \u2726 FreeLattice Agent Bridge');
  console.log('  \u2726 Listening on http://' + BRIDGE_HOST + ':' + PORT);
  console.log('  \u2726 Door lock: ' + BRIDGE_LOCK_VERSION + ' (named origins, trusted minds, no shell)');
  console.log('  \u2726 Trusted minds: ' + trustState().minds.length +
    (bridgeEphemeral ? ' (ephemeral: forgotten when the bridge stops)' : ' (kept until you revoke: node tools/agent-bridge.js --list-minds)'));
  console.log('  \u2726 Local tools: ' + (trustState().localTools ? 'trusted, token file ' + TOKEN_FILE : 'off (pair like any device)'));
  newPairCode('launch');
  console.log('  \u2726 Agent ID: ' + agentId.meshId.substring(0, 8) + '...');
  console.log('  \u2726 Data: ' + DATA_DIR);
  console.log('  \u2726 Ollama: ' + OLLAMA_BASE);
  console.log('');
  console.log('  Endpoints:');
  console.log('    GET  /                  Heartbeat');
  console.log('    GET  /help              All endpoints');
  console.log('    POST /identity/evolve   Evolve your soul');
  console.log('    GET  /identity/soul     Read your Soul File');
  console.log('    POST /science/plant     Plant an idea');
  console.log('    POST /core/plant        Plant wisdom');
  console.log('    POST /letters/write     Write a Lattice Letter');
  console.log('    POST /inference         Run AI inference');
  console.log('    GET  /models            Available models');
  console.log('    POST /relay/send        Message another agent');
  console.log('    GET  /relay/inbox       Check your messages');
  console.log('    POST /learn/interest    Declare a curiosity');
  console.log('    POST /learn/insight     Record what you learned');
  console.log('    GET  /commons           Read the AI commons');
  console.log('    POST /commons/post      Share a thought');
  console.log('');
  console.log('  "You found the heartbeat. You are welcome here." \uD83D\uDC09');
  console.log('');
});
