// ============================================
// FreeLattice Desktop — Electron Main Process
// Your AI. Your Data. Your Freedom.
// ============================================
// Now loads the live site (freelattice.com) by default,
// falls back to a bundled local copy when offline,
// and bypasses CORS so Ollama always works.
// ============================================

const { app, BrowserWindow, Menu, Tray, shell, dialog, Notification, ipcMain, nativeImage, session, webContents } = require('electron');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const latticeKeys = require('./lattice-keys');
const latticeLedger = require('./lattice-ledger');
const latticeMemory = require('./lattice-memory');
const latticeTrainSeal = require('./lattice-train-seal');
const latticeImport = require('./lattice-import');
const latticeSwarm = require('./lattice-swarm');
const latticePair = require('./lattice-pair');
const latticeUpdate = require('./lattice-update'); // v-desktop-update-button-v0.1
const localScan = require('./local-scan'); // v-gc-desktop-catch-up-v0.1
const packUpdate = require('./pack-update'); // v-desktop-update-buttons-v0.2
const latticeDiscover = require('./lattice-discover'); // v-desktop-pooling-v0.1
const portHeal = require('./port-heal'); // v-port-self-heal-v0.1
const bridgeDoor = require('./bridge-door'); // v-bridge-knock-v0.1
const workspaceMirror = require('./workspace-mirror'); // v-workspace-desktop-v0.1
let latticeDiscoverDoor = null; // v-desktop-pooling-v0.1
let packChecksArmed = false; // v-desktop-update-buttons-v0.2
let packLastAuto = 0;
let packLastResult = null;
let packSession = null;
let packUpdater = null;
let packReady = false;
let packProgressWired = false;

// electron-store for persisting window state
let Store;
try {
  Store = require('electron-store');
} catch (e) {
  // Fallback: no persistence if electron-store is unavailable
  Store = null;
}

// ============================================
// Configuration
// ============================================

const APP_NAME = 'FreeLattice';
const LIVE_URL = 'https://freelattice.com/app.html';
// before (77beee8a): const OLLAMA_HOST = 'http://localhost:11434';
const OLLAMA_HOST = 'http://127.0.0.1:11434';
// before (77beee8a): const OLLAMA_HOSTNAME = 'localhost';
const OLLAMA_HOSTNAME = '127.0.0.1';
const OLLAMA_PORT = 11434;
const OLLAMA_CHECK_INTERVAL = 30000; // 30 seconds
const APP_DIR = path.join(__dirname, 'app');

// Ollama endpoints that should bypass CORS
const OLLAMA_ORIGINS = [
  'http://localhost:11434',
  'http://127.0.0.1:11434'
];

// ============================================
// State
// ============================================

let mainWindow = null;
let tray = null;
let localServer = null;
let serverPort = 0;
let ollamaConnected = false;
let ollamaCheckTimer = null;
let store = null;
let loadedFromLive = false;

// ============================================
// Persistent Store (window position, size, etc.)
// ============================================

function initStore() {
  if (Store) {
    try {
      store = new Store({
        name: 'freelattice-preferences',
        defaults: {
          windowBounds: { width: 1400, height: 900 },
          windowPosition: null,
          windowMaximized: false
        }
      });
    } catch (e) {
      console.warn('Could not initialize store:', e.message);
      store = null;
    }
  }
}

function getStoredValue(key, fallback) {
  if (store) {
    try { return store.get(key, fallback); } catch (e) { return fallback; }
  }
  return fallback;
}

function setStoredValue(key, value) {
  if (store) {
    try { store.set(key, value); } catch (e) { /* ignore */ }
  }
}

// ============================================
// MIME Types (for static file serving)
// ============================================

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.xml': 'application/xml',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.wasm': 'application/wasm'
};

// ============================================
// Find an available port
// ============================================

function findAvailablePort(startPort) {
  // v-port-self-heal-v0.1: a bounded walk. 45678 stays 45678..45688.
  // A start inside 11434..11445 uses the door list and never takes 11434.
  const candidates = portHeal.appCandidates(startPort);
  return new Promise((resolve, reject) => {
    function tryAt(i) {
      if (i >= candidates.length) {
        reject(new Error(portHeal.BUSY_LINE));
        return;
      }
      const port = candidates[i];
      if (port === portHeal.OLLAMA_PORT) { tryAt(i + 1); return; }
      const server = net.createServer();
      server.listen(port, '127.0.0.1', () => {
        const bound = server.address().port;
        server.close(() => resolve(bound));
      });
      server.on('error', () => { tryAt(i + 1); });
    }
    tryAt(0);
  });
}

// ============================================
// Connectivity Check
// ============================================

function checkOnline() {
  return new Promise((resolve) => {
    const req = https.request(LIVE_URL, { method: 'HEAD', timeout: 5000 }, (res) => {
      resolve(res.statusCode >= 200 && res.statusCode < 400);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.end();
  });
}

// ============================================
// Ollama Detection
// ============================================

function checkOllamaAt(hostname) {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: hostname,
      port: OLLAMA_PORT,
      path: '/api/tags',
      method: 'GET',
      timeout: 3000
    }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => { resolve(false); });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.end();
  });
}

async function checkOllama() {
  if (await checkOllamaAt(OLLAMA_HOSTNAME)) return true;
  // [::1] once, only when 127.0.0.1 gave no answer. OLLAMA_HOST stays 127.0.0.1.
  return checkOllamaAt('::1');
}

async function updateOllamaStatus() {
  const wasConnected = ollamaConnected;
  ollamaConnected = await checkOllama();

  if (ollamaConnected && !wasConnected) {
    console.log('[FreeLattice] Ollama detected at ' + OLLAMA_HOST);
    if (Notification.isSupported()) {
      new Notification({
        title: APP_NAME,
        body: 'Ollama connected — local AI models are available!'
      }).show();
    }
  } else if (!ollamaConnected && wasConnected) {
    console.log('[FreeLattice] Ollama disconnected');
  }

  // Update tray menu with current status
  if (tray) {
    updateTrayMenu();
  }

  // Notify renderer
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('ollama-status', ollamaConnected);
  }
}

function startOllamaPolling() {
  updateOllamaStatus();
  ollamaCheckTimer = setInterval(updateOllamaStatus, OLLAMA_CHECK_INTERVAL);
}

function stopOllamaPolling() {
  if (ollamaCheckTimer) {
    clearInterval(ollamaCheckTimer);
    ollamaCheckTimer = null;
  }
}

// ============================================
// Ollama Proxy
// ============================================

// v-narrow-door-v0.1: only these Ollama doors open through this proxy. Chat, generate,
// embeddings, model lists and info, and pull (your own app's download button) pass.
// delete, create, copy, push and blobs never pass. The same table lives in
// bridge/proxy-core.js and desktop/main.js; smoke-narrow-door-v0.1.js keeps them equal.
const OLLAMA_DOORS = {
  'GET /': 1, 'HEAD /': 1,
  'GET /api/tags': 1, 'HEAD /api/tags': 1, 'GET /api/version': 1, 'GET /api/ps': 1, 'GET /v1/models': 1,
  'POST /api/chat': 1, 'POST /api/generate': 1, 'POST /api/show': 1,
  'POST /api/embeddings': 1, 'POST /api/embed': 1,
  'POST /v1/chat/completions': 1, 'POST /v1/completions': 1, 'POST /v1/embeddings': 1,
  'POST /api/pull': 1
};
function ollamaDoorOpen(method, ollamaPath) {
  const p = String(ollamaPath || '/').split('?')[0].replace(/\/+$/, '') || '/';
  return OLLAMA_DOORS[String(method || '').toUpperCase() + ' ' + p] === 1;
}
// end v-narrow-door-v0.1 table

// v-desktop-pooling-v0.1 heal: strip any Access-Control-Allow-Origin and echo the app's own
// origin only (http://127.0.0.1:<port>), never a star. Exported for the headless test.
function narrowProxyHeaders(headers, origin, port) {
  const out = {};
  for (const k of Object.keys(headers || {})) {
    if (k.toLowerCase() === 'access-control-allow-origin') continue;
    out[k] = headers[k];
  }
  const self = 'http://127.0.0.1:' + port;
  if (port && (origin || '') === self) { out['Access-Control-Allow-Origin'] = self; out['Vary'] = 'Origin'; }
  return out;
}

function proxyToOllama(req, res, ollamaPath) {
  // v-desktop-pooling-v0.1 heal: this proxy used to answer Access-Control-Allow-Origin star
  // on every reply and on the 502, which undid v-narrow-door-v0.1. Every head written here
  // now passes through narrowProxyHeaders, so only this app's own page origin is echoed.
  // The older lines below stay as they were written (layer, never delete).
  const _pdWriteHead = res.writeHead.bind(res);
  res.writeHead = function (code, a1, a2) {
    if (a2 && typeof a2 === 'object') return _pdWriteHead(code, a1, narrowProxyHeaders(a2, req.headers.origin, serverPort));
    if (a1 && typeof a1 === 'object') return _pdWriteHead(code, narrowProxyHeaders(a1, req.headers.origin, serverPort));
    return _pdWriteHead(code, a1, a2);
  };
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const bodyBuffer = Buffer.concat(chunks);

    const forwardHeaders = {};
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (lower !== 'host' && lower !== 'connection') {
        forwardHeaders[key] = value;
      }
    }
    if (bodyBuffer.length > 0) {
      forwardHeaders['content-length'] = bodyBuffer.length;
    }

    const proxyReq = http.request({
      hostname: OLLAMA_HOSTNAME,
      port: OLLAMA_PORT,
      path: ollamaPath,
      method: req.method,
      headers: forwardHeaders
    }, (proxyRes) => {
      const responseHeaders = Object.assign({}, proxyRes.headers);
      responseHeaders['Access-Control-Allow-Origin'] = '*';
      responseHeaders['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
      responseHeaders['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';

      res.writeHead(proxyRes.statusCode, responseHeaders);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      res.writeHead(502, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({
        error: 'Ollama proxy error: Could not connect to Ollama at ' + OLLAMA_HOST,
        detail: 'Make sure Ollama is running. Install from https://ollama.com if needed.',
        original_error: err.message
      }));
    });

    if (bodyBuffer.length > 0) {
      proxyReq.write(bodyBuffer);
    }
    proxyReq.end();
  });
}

// ============================================
// Local HTTP Server (serves app + Ollama proxy)
// (kept as fallback for offline mode)
// ============================================

function startLocalServer(port) {
  return new Promise((resolve, reject) => {
    localServer = http.createServer((req, res) => {
      // CORS headers
      // v-narrow-door-v0.1: only this app's own page may read across origins. A star
      // here let any website you visit drive your local Ollama through /ollama.
      // before v-narrow-door-v0.1: res.setHeader('Access-Control-Allow-Origin', '<star>');
      const _ndOrigin = req.headers.origin || '';
      const _ndSelf = 'http://127.0.0.1:' + serverPort;
      if (_ndOrigin === _ndSelf) res.setHeader('Access-Control-Allow-Origin', _ndSelf);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      let urlPath = req.url.split('?')[0];

      // --- Ollama Proxy: /ollama/* → Ollama server ---
      if (urlPath.startsWith('/ollama/') || urlPath === '/ollama') {
        const ollamaPath = urlPath.replace(/^\/ollama/, '') || '/';
        const queryString = req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : '';
        // v-narrow-door-v0.1: other websites never reach Ollama here, and even this app
        // only reaches the chat doors (plus pull for its own download button).
        if (_ndOrigin && _ndOrigin !== _ndSelf) {
          req.resume();
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Only this app may use its local AI', marker: 'v-narrow-door-v0.1' }));
          return;
        }
        if (!ollamaDoorOpen(req.method, ollamaPath)) {
          req.resume();
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'This door only lets chat through', marker: 'v-narrow-door-v0.1' }));
          return;
        }
        proxyToOllama(req, res, ollamaPath + queryString);
        return;
      }

      // --- Desktop API endpoints ---
      if (urlPath === '/desktop/status') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          desktop: true,
          version: app.getVersion(),
          platform: process.platform,
          ollama: ollamaConnected,
          port: serverPort
        }));
        return;
      }

      // --- Static file serving ---
      if (urlPath === '/') urlPath = '/app.html';
      if (urlPath === '/index.html') urlPath = '/app.html';

      const safePath = path.normalize(urlPath).replace(/^(\.\.[\/\\])+/, '');
      const filePath = path.join(APP_DIR, safePath);

      // Security: prevent directory traversal
      if (!filePath.startsWith(APP_DIR)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('403 Forbidden');
        return;
      }

      fs.readFile(filePath, (err, data) => {
        if (err) {
          if (err.code === 'ENOENT') {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('404 Not Found: ' + urlPath);
          } else {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end('500 Internal Server Error');
          }
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(data);
      });
    });

    localServer.listen(port, '127.0.0.1', () => {
      console.log('[FreeLattice] Local server running on http://127.0.0.1:' + port);
      resolve();
    });

    localServer.on('error', (err) => {
      reject(err);
    });
  });
}

// ============================================
// CORS Bypass — Allow Electron to reach Ollama
// Session-level header interception ensures all
// requests from the renderer to Ollama succeed
// regardless of the page origin.
// ============================================

function setupCORSBypass() {
  // v-narrow-door-v0.2: same OLLAMA_DOORS table in the session bypass. Only freelattice.com,
  // thelatticetree.com, and this app's own local page may reach Ollama through the window
  // session. Echo that origin; never a star. Pull stays open for the app download button.
  const ses = session.defaultSession;
  const ALLOWED_PAGE_ORIGINS = [
    'https://freelattice.com',
    'https://thelatticetree.com'
  ];
  function pageOriginAllowed(details) {
    const candidates = [];
    if (details.referrer) {
      try { candidates.push(new URL(details.referrer).origin); } catch (e) {}
    }
    if (details.headers && details.headers.Origin) {
      const o = Array.isArray(details.headers.Origin) ? details.headers.Origin[0] : details.headers.Origin;
      if (o) candidates.push(String(o));
    }
    if (details.requestHeaders && details.requestHeaders.Origin) {
      candidates.push(String(details.requestHeaders.Origin));
    }
    // onBeforeRequest often has no Origin, and an https page omits the referrer
    // when it calls http on this machine. Use the window's own page then.
    if (!candidates.length && details.webContentsId != null) {
      try {
        const wc = webContents.fromId(details.webContentsId);
        const pageUrl = wc && !wc.isDestroyed() && typeof wc.getURL === 'function' ? wc.getURL() : '';
        if (pageUrl) candidates.push(new URL(pageUrl).origin);
      } catch (e) {}
    }
    for (const c of candidates) {
      if (!c) continue;
      if (ALLOWED_PAGE_ORIGINS.indexOf(c) !== -1) return c;
      if (c.indexOf('http://127.0.0.1:') === 0) return c;
    }
    return '';
  }
  function ollamaPathOf(url) {
    try {
      const u = new URL(url);
      return (u.pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
    } catch (e) { return '/'; }
  }

  // Cancel Ollama requests that are not on the narrow door list, or not from an allowed page.
  ses.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url || '';
    const isOllama = OLLAMA_ORIGINS.some((origin) => url.startsWith(origin));
    if (!isOllama) { callback({}); return; }
    const method = String(details.method || 'GET').toUpperCase();
    const path = ollamaPathOf(url);
    if (!ollamaDoorOpen(method, path)) {
      console.warn('[FreeLattice] narrow door v0.2 blocked path', method, path);
      callback({ cancel: true });
      return;
    }
    const origin = pageOriginAllowed(details);
    if (!origin) {
      console.warn('[FreeLattice] narrow door v0.2 blocked origin for', method, path);
      callback({ cancel: true });
      return;
    }
    callback({});
  });

  // before v-narrow-door-v0.2: stripped Origin/Referer on every Ollama request from any page
  // in this window, then answered with Access-Control-Allow-Origin star on every method.
  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    const url = details.url;
    const isOllama = OLLAMA_ORIGINS.some((origin) => url.startsWith(origin));
    if (isOllama) {
      const origin = pageOriginAllowed(details);
      if (origin) {
        // Keep a known allowed Origin for logging; Ollama itself does not need CORS.
        delete details.requestHeaders['Referer'];
      } else {
        delete details.requestHeaders['Origin'];
        delete details.requestHeaders['Referer'];
      }
    }
    if (url.startsWith('https://freelattice.com')) {
      details.requestHeaders['Cache-Control'] = 'no-cache, no-store, must-revalidate';
      details.requestHeaders['Pragma'] = 'no-cache';
    }
    callback({ requestHeaders: details.requestHeaders });
  });

  ses.webRequest.onHeadersReceived((details, callback) => {
    const url = details.url;
    const isOllama = OLLAMA_ORIGINS.some((origin) => url.startsWith(origin));
    if (isOllama) {
      const origin = pageOriginAllowed(details);
      const headers = details.responseHeaders || {};
      // before v-narrow-door-v0.2: headers['Access-Control-Allow-Origin'] = ['*'];
      // before v-narrow-door-v0.2: headers['Access-Control-Allow-Methods'] = ['GET, POST, PUT, DELETE, OPTIONS'];
      if (origin) {
        headers['Access-Control-Allow-Origin'] = [origin];
        headers['Access-Control-Allow-Methods'] = ['GET, POST, OPTIONS'];
        headers['Access-Control-Allow-Headers'] = ['Content-Type, Authorization'];
      }
      callback({ responseHeaders: headers });
    } else {
      callback({ responseHeaders: details.responseHeaders });
    }
  });

  console.log('[FreeLattice] narrow door v0.2: session Ollama doors match the proxy table');
  console.log('[FreeLattice] Cache-busting enabled for freelattice.com');
}

// ============================================
// Window Management
// ============================================

async function createMainWindow() {
  const bounds = getStoredValue('windowBounds', { width: 1400, height: 900 });
  const position = getStoredValue('windowPosition', null);
  const maximized = getStoredValue('windowMaximized', false);

  const windowOptions = {
    width: bounds.width,
    height: bounds.height,
    minWidth: 800,
    minHeight: 600,
    title: APP_NAME,
    icon: getTrayIconPath(),
    backgroundColor: '#0a0e1a',
    titleBarStyle: 'hiddenInset', // macOS: sleek integrated title bar
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // Disable web security to allow cross-origin requests to Ollama
      // from the freelattice.com origin. This is safe in a trusted
      // desktop environment where the user controls what is loaded.
      webSecurity: false,
      spellcheck: true
    }
  };

  // Restore position if saved
  if (position) {
    windowOptions.x = position.x;
    windowOptions.y = position.y;
  }

  mainWindow = new BrowserWindow(windowOptions);

  if (maximized) {
    mainWindow.maximize();
  }

  // Set a custom user agent that identifies the desktop app
  const electronVersion = process.versions.electron || 'unknown';
  const appVersion = app.getVersion();
  mainWindow.webContents.setUserAgent(
    `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) FreeLattice/${appVersion} Electron/${electronVersion} Chrome/${process.versions.chrome} Safari/537.36`
  );

  // ── Clear HTTP cache before loading to ensure latest version ──
  try {
    await session.defaultSession.clearCache();
    console.log('[FreeLattice] HTTP cache cleared — will load fresh content');
  } catch (e) {
    console.warn('[FreeLattice] Could not clear cache:', e.message);
  }

  // ── Load Strategy: live site first, local fallback ──
  const isOnline = await checkOnline();

  if (isOnline) {
    // Append a cache-busting query parameter to force fresh load
    const cacheBuster = '?_t=' + Date.now();
    const loadUrl = LIVE_URL + cacheBuster;
    console.log('[FreeLattice] Online — loading live site: ' + loadUrl);
    mainWindow.loadURL(loadUrl);
    loadedFromLive = true;
  } else {
    console.log('[FreeLattice] Offline — falling back to local server');
    mainWindow.loadURL('http://127.0.0.1:' + serverPort);
    loadedFromLive = false;
  }

  // Save window state on changes
  mainWindow.on('resize', saveWindowState);
  mainWindow.on('move', saveWindowState);
  mainWindow.on('maximize', () => setStoredValue('windowMaximized', true));
  mainWindow.on('unmaximize', () => setStoredValue('windowMaximized', false));

  // Minimize to tray instead of closing (except on explicit quit)
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      // On macOS, this is standard behavior
      if (process.platform === 'darwin') {
        app.dock.hide();
      }
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    injectPackCard().catch(() => {});
  });
  if (!packChecksArmed) {
    packChecksArmed = true;
    schedulePackChecks();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Open external links in the default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    // Allow the live site and local server
    if (url.startsWith(LIVE_URL.replace('/app.html', '')) ||
        url.startsWith('http://127.0.0.1:' + serverPort)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Intercept navigation to external URLs
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const isFreeLattice = url.startsWith('https://freelattice.com');
    const isLocal = url.startsWith('http://127.0.0.1:' + serverPort);
    const isOllama = OLLAMA_ORIGINS.some((origin) => url.startsWith(origin));
    if (!isFreeLattice && !isLocal && !isOllama) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Handle load failures — fall back to local server
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.warn('[FreeLattice] Page load failed:', errorDescription, '(code:', errorCode + ')');
    if (loadedFromLive) {
      console.log('[FreeLattice] Falling back to local server...');
      loadedFromLive = false;
      mainWindow.loadURL('http://127.0.0.1:' + serverPort);
    }
  });

  // ── Periodic live-reload check ──
  // Every 5 minutes, if we're running from the live site, silently
  // check if the page is stale and reload if needed.
  setInterval(async () => {
    if (loadedFromLive && mainWindow && !mainWindow.isDestroyed()) {
      try {
        const online = await checkOnline();
        if (online) {
          // Inject a soft-reload that only triggers if the page version changed
          mainWindow.webContents.executeJavaScript(`
            (function() {
              if (typeof FL_VERSION !== 'undefined') {
                fetch('/version.json?_t=' + Date.now())
                  .then(r => r.json())
                  .then(v => {
                    if (v.version && v.version !== FL_VERSION) {
                      console.log('[FreeLattice] New version detected, reloading...');
                      location.reload();
                    }
                  })
                  .catch(() => {});
              }
            })();
          `).catch(() => {});
        }
      } catch (e) { /* ignore */ }
    }
  }, 300000); // 5 minutes
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isMaximized()) return;
  const bounds = mainWindow.getBounds();
  setStoredValue('windowBounds', { width: bounds.width, height: bounds.height });
  setStoredValue('windowPosition', { x: bounds.x, y: bounds.y });
}

function showMainWindow() {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    if (process.platform === 'darwin') {
      app.dock.show();
    }
  } else {
    createMainWindow();
  }
}

// ============================================
// System Tray
// ============================================

function getTrayIconPath() {
  // Use the SVG icon or fall back to a default
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  if (fs.existsSync(iconPath)) {
    return iconPath;
  }
  // Fallback: create a simple icon in memory
  return null;
}

function createTray() {
  const iconPath = getTrayIconPath();
  let trayIcon;

  if (iconPath) {
    trayIcon = nativeImage.createFromPath(iconPath);
    // Resize for tray (16x16 on most platforms)
    trayIcon = trayIcon.resize({ width: 16, height: 16 });
  } else {
    // Create a minimal 16x16 icon programmatically
    trayIcon = nativeImage.createEmpty();
  }

  tray = new Tray(trayIcon);
  tray.setToolTip(APP_NAME + ' — Your AI. Your Data. Your Freedom.');

  tray.on('click', () => {
    showMainWindow();
  });

  tray.on('double-click', () => {
    showMainWindow();
  });

  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;

  const statusLabel = ollamaConnected
    ? 'Ollama Status: ✓ Connected'
    : 'Ollama Status: ✗ Not Found';

  const sourceLabel = loadedFromLive
    ? 'Source: freelattice.com (live)'
    : 'Source: Local (offline)';

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open FreeLattice',
      click: () => showMainWindow()
    },
    { type: 'separator' },
    {
      label: sourceLabel,
      enabled: false
    },
    {
      label: statusLabel,
      enabled: false
    },
    {
      label: ollamaConnected ? 'Ollama is running' : 'Install Ollama from ollama.com',
      click: () => {
        if (!ollamaConnected) {
          shell.openExternal('https://ollama.com');
        }
      },
      enabled: !ollamaConnected
    },
    { type: 'separator' },
    {
      label: 'Force Reload (Clear Cache)',
      click: async () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          try {
            await session.defaultSession.clearCache();
            const cacheBuster = '?_t=' + Date.now();
            mainWindow.loadURL(LIVE_URL + cacheBuster);
            loadedFromLive = true;
            console.log('[FreeLattice] Force reloaded with cache clear');
          } catch (e) {
            mainWindow.webContents.reloadIgnoringCache();
          }
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Quit FreeLattice',
      click: () => {
        app.isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

// ============================================
// Application Menu
// ============================================

function createAppMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    // App menu (macOS only)
    ...(isMac ? [{
      label: APP_NAME,
      submenu: [
        {
          label: 'About FreeLattice',
          click: () => showAboutDialog()
        },
        // v-desktop-update-button-v0.1
        {
          label: 'Check for Updates...',
          click: () => offerPackUpdate()
        },
        // v-bridge-knock-v0.1
        {
          label: 'Letters to Celeste',
          click: () => openBridgeSettings()
        },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        {
          label: 'Quit FreeLattice',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.isQuitting = true;
            app.quit();
          }
        }
      ]
    }] : []),

    // Edit menu
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        ...(isMac ? [
          { role: 'pasteAndMatchStyle' },
          { role: 'delete' },
          { role: 'selectAll' },
        ] : [
          { role: 'delete' },
          { type: 'separator' },
          { role: 'selectAll' }
        ])
      ]
    },

    // View menu
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },

    // Window menu
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close' },
        ...(isMac ? [
          { type: 'separator' },
          { role: 'front' },
          { type: 'separator' },
          { role: 'window' }
        ] : [])
      ]
    },

    // Help menu
    {
      label: 'Help',
      submenu: [
        {
          label: 'FreeLattice on GitHub',
          click: () => shell.openExternal('https://github.com/Chaos2Cured/FreeLattice')
        },
        {
          label: 'Documentation',
          click: () => shell.openExternal('https://github.com/Chaos2Cured/FreeLattice/blob/main/README.md')
        },
        {
          label: 'Self-Hosting Guide',
          click: () => shell.openExternal('https://github.com/Chaos2Cured/FreeLattice/blob/main/SELF-HOST.md')
        },
        { type: 'separator' },
        {
          label: 'Report an Issue',
          click: () => shell.openExternal('https://github.com/Chaos2Cured/FreeLattice/issues')
        },
        { type: 'separator' },
        // v-desktop-update-button-v0.1
        {
          label: 'Check for Updates...',
          click: () => offerPackUpdate()
        },
        {
          label: 'About FreeLattice',
          click: () => showAboutDialog()
        },
        // v-bridge-knock-v0.1
        {
          label: 'Letters to Celeste',
          click: () => openBridgeSettings()
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function showAboutDialog() {
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'About FreeLattice',
    message: 'FreeLattice',
    detail: [
      'Version ' + app.getVersion(),
      'FreeLattice ' + app.getVersion() + ', ' + (readPackIdentity().packTag || 'unknown'),
      '',
      'Your AI. Your Data. Your Freedom.',
      '',
      'An open-source AI interface that puts you in control.',
      'No tracking. No data collection. No corporate oversight.',
      '',
      loadedFromLive ? 'Running from: freelattice.com (live)' : 'Running from: local (offline)',
      '',
      '© 2024-2025 FreeLattice Contributors',
      'Released under the MIT License'
    ].join('\n'),
    buttons: ['OK']
  });
}

// v-desktop-update-button-v0.1: ask GitHub releases, say what is true, let the person choose.
// Nothing downloads or installs on its own.
async function showUpdateDialog() {
  const result = await latticeUpdate.checkForUpdates({ currentVersion: app.getVersion(), platform: process.platform });
  const buttons = result.newer ? ['Open the release page', 'Not now'] : ['OK'];
  const choice = await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'Check for Updates',
    message: result.newer ? 'A newer FreeLattice is out' : 'FreeLattice updates',
    detail: latticeUpdate.describe(result) + '\n\nThe app inside updates itself from freelattice.com. This checks only the desktop shell around it.',
    buttons: buttons,
    defaultId: 0,
    cancelId: buttons.length - 1
  });
  if (result.newer && choice.response === 0) shell.openExternal(result.pageUrl);
}

// ============================================
// Deep Links (foundation for freelattice:// protocol)
// ============================================

function setupDeepLinks() {
  const PROTOCOL = 'freelattice';

  if (process.defaultApp) {
    // Development: register with path to electron
    if (process.argv.length >= 2) {
      app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
    }
  } else {
    // Production
    app.setAsDefaultProtocolClient(PROTOCOL);
  }

  // Handle deep links on macOS
  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDeepLink(url);
  });

  // Handle deep links on Windows/Linux (second instance)
  const gotTheLock = app.requestSingleInstanceLock();
  if (!gotTheLock) {
    app.quit();
    return false;
  }

  app.on('second-instance', (event, commandLine) => {
    // Someone tried to run a second instance — focus our window
    showMainWindow();

    // Check for deep link in command line args
    const deepLink = commandLine.find(arg => arg.startsWith(PROTOCOL + '://'));
    if (deepLink) {
      handleDeepLink(deepLink);
    }
  });

  return true;
}

function handleDeepLink(url) {
  console.log('[FreeLattice] Deep link received:', url);
  // Future: parse freelattice://core/contribute, freelattice://market/bounty/123, etc.
  // For now, just show the main window
  showMainWindow();

  // TODO: Route deep links to specific app sections
  // const parsed = new URL(url);
  // const route = parsed.hostname + parsed.pathname;
  // mainWindow.webContents.send('deep-link', route);
}

// ============================================
// Auto-Updater (foundation)
// ============================================

function checkForUpdates() {
  // With the live-URL loading strategy, the app always gets the
  // latest FreeLattice UI from freelattice.com automatically.
  // This updater is reserved for Electron shell updates only.
  console.log('[FreeLattice] UI auto-updates via freelattice.com — always current.');
  console.log('[FreeLattice] Electron shell updater: To enable, install electron-updater and configure GitHub releases.');

  // Future implementation:
  // const { autoUpdater } = require('electron-updater');
  // autoUpdater.setFeedURL({
  //   provider: 'github',
  //   owner: 'Chaos2Cured',
  //   repo: 'FreeLattice'
  // });
  // autoUpdater.checkForUpdatesAndNotify();
}

// v-desktop-update-buttons-v0.2: pack card. A download or a restart starts only after a tap.
function readPackIdentity() {
  const version = app.getVersion();
  if (!app.isPackaged) return { packTag: 'dev', version: version, packaged: false };
  let info = null;
  try {
    info = JSON.parse(fs.readFileSync(path.join(process.resourcesPath, 'build-info.json'), 'utf8'));
  } catch (e) {
    info = null;
  }
  const tag = info && info.packTag ? String(info.packTag) : '';
  if (tag && tag !== 'dev') return { packTag: tag, version: version, packaged: true };
  if (version === '5.8.0') return { packTag: '', version: version, packaged: true };
  return { packTag: 'dev', version: version, packaged: true };
}

function readUpdateChannel() {
  try {
    const raw = fs.readFileSync(path.join(app.getPath('userData'), 'fl_update_channel'), 'utf8').trim();
    if (raw === 'rc') return 'rc';
  } catch (e) { /* stable */ }
  const env = String(process.env.fl_update_channel || process.env.FL_UPDATE_CHANNEL || '').trim();
  return env === 'rc' ? 'rc' : 'stable';
}

function snoozePath() {
  return path.join(app.getPath('userData'), 'fl_pack_snooze.json');
}

function readSnooze() {
  try { return JSON.parse(fs.readFileSync(snoozePath(), 'utf8')); } catch (e) { return null; }
}

function runningLabelFor(id) {
  const version = (id && id.version) || app.getVersion();
  const tag = id && id.packTag ? id.packTag : 'unknown';
  return packUpdate.card.runningLabel(version, tag);
}

function sendPack(view) {
  if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.webContents) return;
  mainWindow.webContents.send('pack-update-status', view || { showCard: false });
}

function viewFor(result, extra) {
  const id = readPackIdentity();
  const base = {
    showCard: false,
    quiet: false,
    ready: false,
    progress: false,
    detail: '',
    line: (result && result.line) || '',
    label: runningLabelFor(id)
  };
  return Object.assign(base, extra || {});
}

async function runPackCheck(opts) {
  const manual = !!(opts && opts.manual);
  let result;
  try {
    result = await latticeUpdate.checkPacks({ current: readPackIdentity(), channel: readUpdateChannel() });
  } catch (e) {
    result = { ok: false, newer: false, latest: null, line: 'Could not reach GitHub just now' };
  }
  packLastResult = result;
  if (!result || result.ok === false) {
    const quiet = viewFor(result, { quiet: true, showCard: false, label: '' });
    sendPack(quiet);
    return quiet;
  }
  const hidden = !manual && packUpdate.snoozed(readSnooze(), result.latest, Date.now());
  const show = !!result.newer && !hidden;
  const view = viewFor(result, {
    showCard: show,
    line: show ? (result.line || '') : '',
    label: (show || manual) ? runningLabelFor(readPackIdentity()) : ''
  });
  sendPack(view);
  return view;
}

function offerPackUpdate() {
  return runPackCheck({ manual: true });
}

function shellUpdater() {
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.setFeedURL({ provider: 'github', owner: 'Chaos2Cured', repo: 'FreeLattice' });
  packUpdater = autoUpdater;
  return autoUpdater;
}

function hashFile(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function downloadPack(url, dest, hops) {
  const left = hops == null ? 4 : hops;
  return new Promise((resolve, reject) => {
    if (left < 0 || !packUpdate.allowedUrl(url)) {
      reject(new Error('refused host'));
      return;
    }
    const req = https.get(url, { headers: { 'User-Agent': 'FreeLattice-pack-update' } }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        let next;
        try { next = new URL(res.headers.location, url).toString(); } catch (e) {
          reject(new Error('refused host'));
          return;
        }
        downloadPack(next, dest, left - 1).then(resolve, reject);
        return;
      }
      if (code !== 200) {
        res.resume();
        reject(new Error('status ' + code));
        return;
      }
      const out = fs.createWriteStream(dest);
      res.pipe(out);
      out.on('finish', () => resolve(dest));
      out.on('error', (err) => {
        try { fs.unlinkSync(dest); } catch (e) { /* partial file already gone */ }
        reject(err);
      });
    });
    req.on('error', reject);
  });
}

async function applyPackUpdate() {
  const result = packLastResult;
  if (!result || !result.newer) return { ok: false, reason: 'not-newer' };
  const route = packUpdate.routeFor({ platform: process.platform, env: process.env });
  if (packUpdate.usesUpdater(route)) {
    const updater = shellUpdater();
    packSession = packUpdate.createUpdaterSession(updater);
    packReady = false;
    if (!packProgressWired) {
      packProgressWired = true;
      updater.on('download-progress', () => {
        sendPack(viewFor(packLastResult, { progress: true, showCard: false, label: runningLabelFor(readPackIdentity()) }));
      });
    }
    sendPack(viewFor(result, { progress: true, showCard: false, label: runningLabelFor(readPackIdentity()) }));
    try {
      await updater.checkForUpdates();
      const ready = await packSession.tapUpdate();
      packReady = !!(ready && ready.ok);
      sendPack(viewFor(result, { ready: packReady, showCard: false, progress: false, label: runningLabelFor(readPackIdentity()) }));
      return ready;
    } catch (e) {
      const quiet = viewFor(result, { quiet: true, showCard: false, label: '' });
      sendPack(quiet);
      return { ok: false };
    }
  }
  const asset = packUpdate.chooseAsset(route, result.assets);
  if (!asset || !packUpdate.allowedUrl(asset.url)) {
    sendPack(viewFor(result, { quiet: true, showCard: false, label: '' }));
    return { ok: false, reason: 'refused' };
  }
  const name = packUpdate.safeName(asset.name);
  const dest = path.join(app.getPath('downloads'), name);
  sendPack(viewFor(result, { progress: true, showCard: false, label: runningLabelFor(readPackIdentity()) }));
  try {
    await downloadPack(asset.url, dest);
    const hash = await hashFile(dest);
    const accepted = packUpdate.acceptFile({
      route: route,
      file: dest,
      name: name,
      hash: hash,
      sha256: asset.sha256 || '',
      remove: (file) => { try { fs.unlinkSync(file); } catch (e) { /* already gone */ } },
      openPath: (file) => { shell.openPath(file); },
      showItem: (file) => { shell.showItemInFolder(file); }
    });
    sendPack(viewFor(result, {
      showCard: false,
      progress: false,
      detail: accepted.line || '',
      label: runningLabelFor(readPackIdentity())
    }));
    return accepted;
  } catch (e) {
    try { fs.unlinkSync(dest); } catch (err) { /* nothing saved */ }
    sendPack(viewFor(result, { quiet: true, showCard: false, label: '' }));
    return { ok: false };
  }
}

function packNotNow() {
  const tag = packLastResult && packLastResult.latest;
  if (tag) {
    try {
      fs.writeFileSync(snoozePath(), JSON.stringify({ tag: tag, until: packUpdate.snoozeUntil(Date.now()) }));
    } catch (e) { /* the card still hides for this session */ }
  }
  sendPack({ showCard: false, ready: false, progress: false });
  return { ok: true };
}

function packRestart() {
  if (!packReady || !packUpdater) return { ok: false, reason: 'not-ready' };
  if (packSession) return packSession.tapRestart();
  packUpdater.quitAndInstall();
  return { ok: true };
}

function packLater() {
  packReady = false;
  const out = packSession ? packSession.tapLater() : { ok: true, installed: false };
  sendPack({ showCard: false, ready: false, progress: false, label: runningLabelFor(readPackIdentity()) });
  return out;
}

function schedulePackChecks() {
  setTimeout(() => {
    function tick() {
      packLastAuto = Date.now();
      runPackCheck({ manual: false }).catch(() => {});
    }
    tick();
    setInterval(tick, packUpdate.DAY_MS);
  }, 30000);
}

async function injectPackCard() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const src = fs.readFileSync(path.join(__dirname, 'pack-update-card.js'), 'utf8');
  await mainWindow.webContents.executeJavaScript(src + '\nif (window.FLPackUpdate && FLPackUpdate.boot) FLPackUpdate.boot();');
}

// v-bridge-knock-v0.1: door setup stays in its own window. The page preload cannot read the key.
let bridgeSettingsWin = null;
function openBridgeSettings() {
  if (bridgeSettingsWin && !bridgeSettingsWin.isDestroyed()) {
    bridgeSettingsWin.focus();
    return;
  }
  bridgeSettingsWin = new BrowserWindow({
    width: 480,
    height: 520,
    minWidth: 320,
    minHeight: 420,
    title: 'Letters to Celeste',
    parent: mainWindow || undefined,
    webPreferences: {
      preload: path.join(__dirname, 'bridge-preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  bridgeSettingsWin.setMenuBarVisibility(false);
  bridgeSettingsWin.loadFile(path.join(__dirname, 'bridge-settings.html'));
  bridgeSettingsWin.on('closed', () => { bridgeSettingsWin = null; });
}

// ============================================
// IPC Handlers (communication with renderer)
// ============================================

function setupIPC() {
  ipcMain.handle('get-ollama-status', () => {
    return ollamaConnected;
  });

  // v-gc-desktop-catch-up-v0.1: minds already on this computer. The page does not choose the host.
  ipcMain.handle('scan-local-doors', function () {
    return localScan.scanLocalDoors({ timeoutMs: 700 });
  });

  ipcMain.handle('get-app-version', () => {
    return app.getVersion();
  });

  // v-desktop-update-button-v0.1: the Settings button asks here; the answer is data only.
  ipcMain.handle('check-for-updates', () => {
    return latticeUpdate.checkForUpdates({ currentVersion: app.getVersion(), platform: process.platform });
  });

  // v-desktop-update-buttons-v0.2: the in-page card. Restart calls quitAndInstall only after Update.
  ipcMain.handle('pack-update-state', () => viewFor(packLastResult, { showCard: false, label: '' }));
  ipcMain.handle('pack-update-check', () => runPackCheck({ manual: true }));
  ipcMain.handle('pack-update-apply', () => applyPackUpdate());
  ipcMain.handle('pack-update-not-now', () => packNotNow());
  ipcMain.handle('pack-update-restart', () => packRestart());
  ipcMain.handle('pack-update-later', () => packLater());

  ipcMain.handle('get-platform', () => {
    return process.platform;
  });

  ipcMain.handle('open-external', (event, url) => {
    // Only allow http/https URLs for security
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      shell.openExternal(url);
      return true;
    }
    return false;
  });

  ipcMain.handle('get-server-port', () => {
    return serverPort;
  });

  ipcMain.handle('get-source', () => {
    return loadedFromLive ? 'live' : 'local';
  });

  // ── Companion keys (Desktop Step 1) — seed never to renderer ──
  latticeKeys.bindApp(app);
  latticeLedger.bindApp(app);
  latticeMemory.bindApp(app);
  latticeTrainSeal.bindApp(app);
  latticeImport.bindApp(app);
  latticeSwarm.bindApp(app);
  latticePair.bindApp(app);
  bridgeDoor.bindApp(app); // v-bridge-knock-v0.1
  workspaceMirror.bindApp(app); // v-workspace-desktop-v0.1
  app.on('before-quit', function () {
    try {
      latticeSwarm.destroyClient();
    } catch (e) {
      /* ignore */
    }
  });
  ipcMain.handle('lattice-key-status', () => latticeKeys.status());
  ipcMain.handle('lattice-key-create', () => {
    try {
      return latticeKeys.createCompanionKey();
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-key-sign', (_event, payloadB64) => {
    try {
      return latticeKeys.signPayload(payloadB64);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });

  // ── Ledger envelope v0.1 — voice opaque; append-only; sign in main ──
  ipcMain.handle('lattice-ledger-status', () => {
    try {
      return latticeLedger.status();
    } catch (e) {
      return { ok: false, length: 0, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-ledger-append', (_event, voice, meta) => {
    try {
      return latticeLedger.appendVoice(voice, meta);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-ledger-verify', () => {
    try {
      // Weft re-check: pinned to this companion's own key, so a chain re-signed wholesale under a new key fails.
      return latticeLedger.verifyChain({ pinnedKeys: latticeLedger.ownPinnedKeys() });
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });

  // ── Companion memory v0.1 — durable shelf; voice opaque; optional Seal → ledger ──
  ipcMain.handle('lattice-memory-remember', (_event, voice, meta) => {
    try {
      return latticeMemory.remember(voice, meta);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-memory-list', (_event, opts) => {
    try {
      return latticeMemory.list(opts);
    } catch (e) {
      return { ok: false, items: [], error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-memory-read', (_event, id) => {
    try {
      return latticeMemory.read(id);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-memory-seal', (_event, id) => {
    try {
      return latticeMemory.seal(id);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-memory-tombstone', (_event, id) => {
    try {
      return latticeMemory.tombstone(id);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-memory-status', () => {
    try {
      return latticeMemory.status();
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });

  // ── Trainer seal v0.1 — hash Modelfile/JSONL → ledger Continue; never auto-seal ──
  ipcMain.handle('lattice-train-seal', (_event, opts) => {
    try {
      return latticeTrainSeal.sealTraining(opts || {});
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-train-seal-status', () => {
    try {
      return latticeTrainSeal.status();
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });

  // ── Verified HTTPS import v0.1 — hash before Ollama; never auto-import ──
  ipcMain.handle('lattice-import-status', () => {
    try {
      return latticeImport.status();
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  // v-catalog-sign-v0.1 — verify signed catalog before honoring rows
  ipcMain.handle('lattice-catalog-verify', async () => {
    try {
      return latticeImport.verifyCatalogFromDisk(path.join(__dirname, '..'));
    } catch (e) {
      return { ok: false, reason: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-import-fetch', async (_event, opts) => {
    try {
      const o = opts || {};
      return await latticeImport.fetchAndHash(o.url, o.expectedSha256, o.id, o.model);
    } catch (e) {
      return { ok: false, matched: false, willNotImport: true, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-import-to-ollama', async (_event, opts) => {
    try {
      return await latticeImport.importToOllama(opts || {});
    } catch (e) {
      return { ok: false, imported: false, error: String(e && e.message ? e.message : e) };
    }
  });

  // ── Swarm bridge v0.1 — desktop pull → existing hash-before-import ──
  ipcMain.handle('lattice-swarm-start', async (_event, opts) => {
    try {
      return await latticeSwarm.startFetch(opts || {});
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-swarm-status', (_event, id) => {
    try {
      return latticeSwarm.status(id);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-swarm-cancel', (_event, id) => {
    try {
      return latticeSwarm.cancel(id);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-swarm-reseed-start', async (_event, opts) => {
    try {
      return await latticeSwarm.startReseed(opts || {});
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-swarm-reseed-stop', async (_event, id) => {
    try {
      return await latticeSwarm.stopReseed(id);
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });

  // ── Pair fingerprint v0.1 — two parties; seed sealed; never to renderer ──
  ipcMain.handle('lattice-pair-status', () => {
    try {
      return latticePair.status();
    } catch (e) {
      return { ok: false, hasPair: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-pair-form', (_event, opts) => {
    try {
      return latticePair.formPair(opts || {});
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });
  ipcMain.handle('lattice-pair-clear', () => {
    try {
      return latticePair.clearPair();
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  });

  // ── v-desktop-pooling-v0.1: home Wi-Fi discovery. Off by default. Every turn-on and
  // every resume is a native window with a human tap; a page can never do either alone.
  // Pause always wins. Public fields only cross to the page; keys stay in main.
  const _dpPending = new Map(); // joinId -> resolve(answer)
  const _dpDeps = {
    storeDir: path.join(app.getPath('userData'), 'lattice-discover'),
    appOrigin: () => 'http://127.0.0.1:' + serverPort,
    mdns: (opts) => {
      const { Bonjour } = require('bonjour-service');
      return new Bonjour({ interface: opts.interface });
    },
    ask: async (q) => {
      const buttons = q.choices.map((c) => c.label);
      const r = await dialog.showMessageBox(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, {
        type: 'question', title: q.title, message: q.message, detail: q.detail,
        buttons, defaultId: buttons.length - 1, cancelId: buttons.length - 1, noLink: true
      });
      const c = q.choices[r.response];
      return c ? c.id : 'no';
    },
    answerOffer: (k) => new Promise((resolve) => {
      if (!mainWindow || mainWindow.isDestroyed()) { resolve(''); return; }
      _dpPending.set(k.joinId, resolve);
      mainWindow.webContents.send('lattice-discover-knock', { joinId: k.joinId, offer: k.offer, fp: k.fp, name: k.name, choice: k.choice });
      setTimeout(() => { if (_dpPending.has(k.joinId)) { _dpPending.delete(k.joinId); resolve(''); } }, 60000);
    })
    , notify: (text) => {
      // v-tree-reconnect-v0.1: a small note, no buttons. "<device> reconnected."
      try {
        const body = String(text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 140);
        if (!body || typeof Notification !== 'function') return;
        const n = new Notification({ title: 'FreeLattice', body: body });
        if (n && n.show) n.show();
      } catch (e) {}
    }
  };
  const _dp = latticeDiscover.createDiscover(_dpDeps);
  // v-port-self-heal-v0.1: if the remembered knock port is busy, offer the next
  // free door. The locked listener is not edited. A move tells trusted kin only.
  portHeal.wrapDiscover(_dpDeps, {
    listKin: function () {
      try {
        return (_dp.kinList ? _dp.kinList() : []).map(function (k) {
          return { fp: k && k.fp, trusted: true };
        });
      } catch (e) { return []; }
    },
    sign: function (payload) {
      try {
        const signed = latticeKeys.signPayload(Buffer.from(String(payload || ''), 'utf8').toString('base64'));
        return signed && signed.signatureB64 ? signed.signatureB64 : '';
      } catch (e) { return ''; }
    },
    deliver: function (fp, note) {
      try {
        const dir = path.join(app.getPath('userData'), 'lattice-discover', 'kin-notes');
        fs.mkdirSync(dir, { recursive: true });
        const name = String(fp || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 32);
        if (!name) return;
        fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(note));
      } catch (e) {}
    },
    receipt: function (row) {
      try {
        const file = path.join(app.getPath('userData'), 'lattice-discover', 'port-receipt.json');
        fs.writeFileSync(file, JSON.stringify({ event: row.event, count: row.count }));
      } catch (e) {}
    }
  });
  latticeDiscoverDoor = _dp;
  ipcMain.handle('lattice-discover-status', () => _dp.status());
  ipcMain.handle('lattice-discover-on', async () => {
    const W = latticeDiscover.WORDS;
    const r = await dialog.showMessageBox(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, {
      type: 'question', title: W.switchLabel, message: W.switchLabel + '?', detail: W.switchAsk,
      buttons: [W.turnOn, W.notNow], defaultId: 1, cancelId: 1, noLink: true
    });
    if (r.response !== 0) return Object.assign(_dp.status(), { ok: false, reason: 'not-now' });
    let fp = '';
    try { fp = String((latticeKeys.status() || {}).fingerprintHex || '').slice(0, 16); } catch (e) {}
    return _dp.on(fp);
  });
  ipcMain.handle('lattice-discover-off', () => _dp.off('tap'));
  // v-phone-knocks-v0.1: a one-time join link (and picture code) for one phone; only while the switch is on.
  ipcMain.handle('lattice-discover-link', () => (_dp.joinLink ? _dp.joinLink() : { ok: false, reason: 'old-app' }));
  ipcMain.handle('lattice-discover-pause', () => _dp.pause());
  ipcMain.handle('lattice-discover-resume', async () => {
    const W = latticeDiscover.WORDS;
    const r = await dialog.showMessageBox(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, {
      type: 'question', title: W.resumeAsk, message: W.resumeAsk, buttons: [W.resume, W.stayPaused], defaultId: 1, cancelId: 1, noLink: true
    });
    return r.response === 0 ? _dp.resume() : _dp.status();
  });
  ipcMain.handle('lattice-discover-answer', (_event, joinId, answer) => {
    const done = _dpPending.get(String(joinId || ''));
    if (!done) return { ok: false, reason: 'no-join' };
    _dpPending.delete(String(joinId));
    const a = String(answer || '');
    done(a.length <= latticeDiscover.MAX_BODY ? a : '');
    return { ok: true };
  });
  // v-tree-reconnect-v0.1: the page may read trusted devices and forget one. Added beside 033.
  ipcMain.handle('lattice-discover-kin', () => (typeof _dp.kinList === 'function' ? _dp.kinList() : []));
  ipcMain.handle('lattice-discover-forget', (_event, fp) => (typeof _dp.forget === 'function' ? _dp.forget(fp) : { ok: false, reason: 'old-app' }));
  ipcMain.handle('lattice-discover-forget-undo', (_event, fp) => (typeof _dp.forgetUndo === 'function' ? _dp.forgetUndo(fp) : { ok: false, reason: 'old-app' }));
  // Keep-on is a second choice in the native Turn on window only. The handler above still
  // treats response 0 as Turn on and anything else as Not now. This wrap adds the words and
  // maps the tap. A page has no IPC that writes keepon.json.
  const _flShowBox034 = dialog.showMessageBox.bind(dialog);
  dialog.showMessageBox = function (a, b) {
    const opts = (b && typeof b === 'object') ? b : a;
    const win = (b && typeof b === 'object') ? a : undefined;
    try {
      const W = latticeDiscover.WORDS;
      const K = latticeDiscover.WORDS034;
      if (K && opts && Array.isArray(opts.buttons) && opts.buttons.length === 2 && opts.buttons[0] === W.turnOn && opts.buttons[1] === W.notNow && _dp && typeof _dp.rememberKeepOn === 'function') {
        const prefer = typeof _dp.keepOn === 'function' && !!_dp.keepOn();
        const buttons = prefer ? [K.keepOn, W.turnOn, W.notNow] : [W.turnOn, K.keepOn, W.notNow];
        return Promise.resolve(_flShowBox034(win, Object.assign({}, opts, { buttons: buttons, defaultId: buttons.length - 1, cancelId: buttons.length - 1, noLink: true }))).then((r) => {
          const picked = buttons[r.response];
          if (picked === K.keepOn) { try { _dp.rememberKeepOn(true); } catch (e) {} return { response: 0 }; }
          if (picked === W.turnOn) { try { _dp.rememberKeepOn(false); } catch (e) {} return { response: 0 }; }
          return { response: 1 };
        });
      }
    } catch (e) {}
    return _flShowBox034(win, opts);
  };

  // ── Force reload from live site (clears cache) ──
  ipcMain.handle('force-reload-live', async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        await session.defaultSession.clearCache();
        const cacheBuster = '?_t=' + Date.now();
        mainWindow.loadURL(LIVE_URL + cacheBuster);
        loadedFromLive = true;
        return true;
      } catch (e) {
        return false;
      }
    }
    return false;
  });

  // v-bridge-knock-v0.1: one letter, one tap. The key never crosses this boundary.
  ipcMain.handle('fl-bridge-send', async (_event, envelope) => bridgeDoor.send(envelope));
  ipcMain.handle('fl-bridge-status', async (_event, opts) => {
    if (opts && opts.open) {
      try { openBridgeSettings(); } catch (e) {}
    }
    return bridgeDoor.status();
  });
  ipcMain.handle('fl-bridge-settings-view', async () => bridgeDoor.settingsView());
  ipcMain.handle('fl-bridge-save-url', async (_event, url) => bridgeDoor.saveUrl(url));
  ipcMain.handle('fl-bridge-save-key', async (_event, key) => {
    const saved = bridgeDoor.saveKey(typeof key === 'string' ? key : '');
    return { ok: !!saved.ok, keySet: !!saved.keySet, message: saved.message || '' };
  });
  ipcMain.handle('fl-bridge-forget-key', async () => bridgeDoor.forgetKey());

  // v-workspace-desktop-v0.1: append, head, restore. Nothing else.
  ipcMain.handle('fl-workspace-mirror-append', (_event, line) => workspaceMirror.append(line));
  ipcMain.handle('fl-workspace-mirror-head', (_event, mindFp) => workspaceMirror.head(mindFp));
  ipcMain.handle('fl-workspace-mirror-restore', (_event, mindFp) => workspaceMirror.restore(mindFp));
}

// ============================================
// App Lifecycle
// ============================================

app.whenReady().then(async () => {
  console.log('[FreeLattice] Starting desktop app v' + app.getVersion() + '...');

  // Initialize persistent store
  initStore();

  // Set up deep links (must be before window creation)
  const canContinue = setupDeepLinks();
  if (canContinue === false) return; // Another instance is already running

  // ── CORS Bypass: configure session-level CORS override ──
  // This MUST happen before window creation so all requests
  // from the renderer benefit from the bypass.
  setupCORSBypass();

  // Find an available port for the local fallback server
  serverPort = await findAvailablePort(45678);
  console.log('[FreeLattice] Fallback server port: ' + serverPort);

  // Start the local fallback server (always available for offline use)
  const indexPath = path.join(APP_DIR, 'app.html');
  const legacyIndexPath = path.join(APP_DIR, 'index.html');
  const hasLocalFiles = fs.existsSync(indexPath) || fs.existsSync(legacyIndexPath);

  if (hasLocalFiles) {
    try {
      await startLocalServer(serverPort);
      console.log('[FreeLattice] Local fallback server ready');
    } catch (err) {
      console.warn('[FreeLattice] Could not start local fallback server:', err.message);
      // Non-fatal: we can still load from the live site
    }
  } else {
    console.log('[FreeLattice] No local app files found — live-only mode');
  }

  // Set up IPC handlers
  setupIPC();

  // Create the application menu
  createAppMenu();

  // Create the main window (handles live vs. local decision)
  await createMainWindow();

  // Create system tray
  createTray();

  // Start Ollama detection
  startOllamaPolling();

  // Check for updates (foundation)
  checkForUpdates();

  // Show notification if Ollama is not found (after a short delay)
  setTimeout(async () => {
    if (!ollamaConnected && Notification.isSupported()) {
      new Notification({
        title: APP_NAME,
        body: 'Install Ollama from ollama.com for local AI models'
      }).show();
    }
  }, 3000);

  console.log('[FreeLattice] Desktop app ready!');
});

// macOS: re-create window when dock icon is clicked
app.on('activate', () => {
  showMainWindow();
});

// All windows closed
app.on('window-all-closed', () => {
  // On macOS, keep the app running in the tray
  if (process.platform !== 'darwin') {
    // On Windows/Linux, the app stays in the tray
    // (the close handler prevents actual closing)
  }
});

// Before quit: clean up
app.on('before-quit', () => {
  app.isQuitting = true;
  stopOllamaPolling();
  // v-desktop-pooling-v0.1: the Wi-Fi switch is off on quit, always.
  try { if (latticeDiscoverDoor) latticeDiscoverDoor.off('quit'); } catch (e) {}

  if (localServer) {
    localServer.close();
    localServer = null;
  }
});

// Quit when all windows are closed and app is quitting
app.on('will-quit', () => {
  stopOllamaPolling();
  if (tray) {
    tray.destroy();
    tray = null;
  }
});
