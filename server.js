#!/usr/bin/env node
// ============================================
// FreeLattice — Local Server (Node.js)
// Zero dependencies. Just run: node server.js
// ============================================

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

// --- Configuration ---
const PORT = parseInt(process.env.PORT, 10) || 3000;
const ROOT = __dirname; // Serve files from the same folder as this script
const OLLAMA_HOST = process.env.OLLAMA_HOST || 'http://localhost:11434';
// before (630b145a): server.listen(PORT, '0.0.0.0', ...)
const SHARE = process.env.FREELATTICE_SHARE === '1' || process.argv.indexOf('--share') !== -1;
// before (f99ea3db): const HOST = SHARE ? '0.0.0.0' : (process.env.HOST || '127.0.0.1');
function hostIsLoopback(value) {
  var v = String(value || '').trim();
  return v === '127.0.0.1' || v === 'localhost' || v === '::1' || v === '[::1]';
}
var askedHost = process.env.HOST || '127.0.0.1';
var HOST = '127.0.0.1';
if (SHARE) HOST = '0.0.0.0';
else if (hostIsLoopback(askedHost)) HOST = askedHost;
else {
  console.warn('HOST is ' + askedHost + ' without --share. That would open every interface. Binding 127.0.0.1. Run again with --share to open this on your WiFi.');
  HOST = '127.0.0.1';
}

function originAllowed(origin, requestHost) {
  if (!origin) return false;
  if (origin === 'https://freelattice.com' || origin === 'https://www.freelattice.com' || origin === 'https://thelatticetree.com') return true;
  if (origin === 'http://localhost' || origin.indexOf('http://localhost:') === 0) return true;
  if (origin === 'http://127.0.0.1' || origin.indexOf('http://127.0.0.1:') === 0) return true;
  if (HOST === '0.0.0.0' && requestHost && (origin === 'http://' + requestHost || origin === 'https://' + requestHost)) return true;
  return false;
}

function corsHeaders(req) {
  // before (630b145a): // Add CORS headers
  // before (630b145a): responseHeaders['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
  // before (630b145a): responseHeaders['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
  var headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin'
  };
  var origin = req && req.headers && req.headers.origin;
  var requestHost = req && req.headers && req.headers.host;
  if (originAllowed(origin, requestHost)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

// Parse Ollama host into components
const ollamaUrl = new URL(OLLAMA_HOST);
const OLLAMA_HOSTNAME = ollamaUrl.hostname;
const OLLAMA_PORT = parseInt(ollamaUrl.port, 10) || 11434;

// --- MIME Types ---
const MIME_TYPES = {
  '.html': 'text/html',
  '.css':  'text/css',
  '.js':   'application/javascript',
  '.json': 'application/json',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif':  'image/gif',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.mp3':  'audio/mpeg',
  '.wav':  'audio/wav',
  '.woff': 'font/woff',
  '.woff2':'font/woff2',
  '.ttf':  'font/ttf',
  '.webp': 'image/webp',
  '.webm': 'video/webm',
  '.mp4':  'video/mp4',
  '.txt':  'text/plain',
  '.md':   'text/markdown',
  '.xml':  'application/xml',
  '.pdf':  'application/pdf',
  '.zip':  'application/zip',
  '.wasm': 'application/wasm'
};

// --- Get local network IP ---
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip internal (loopback) and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

// --- Check if Ollama is running ---
function checkOllama() {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: OLLAMA_HOSTNAME,
      port: OLLAMA_PORT,
      path: '/api/tags',
      method: 'GET',
      timeout: 3000
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => { resolve(true); });
    });
    req.on('error', () => { resolve(false); });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.end();
  });
}

// --- Proxy request to Ollama ---
function proxyToOllama(req, res, ollamaPath) {
  // Collect request body
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const bodyBuffer = Buffer.concat(chunks);

    // Build headers to forward (skip host and connection)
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
      // Forward status and headers from Ollama
      const responseHeaders = Object.assign({}, proxyRes.headers);
      // before (630b145a): responseHeaders['Access-Control-Allow-Origin'] = '*';
      delete responseHeaders['access-control-allow-origin'];
      delete responseHeaders['Access-Control-Allow-Origin'];
      Object.assign(responseHeaders, corsHeaders(req));

      res.writeHead(proxyRes.statusCode, responseHeaders);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      // before (630b145a): 'Access-Control-Allow-Origin': '*'
      // before (630b145a): res.writeHead(502, {
      // before (630b145a): 'Content-Type': 'application/json',
      res.writeHead(502, Object.assign({ 'Content-Type': 'application/json' }, corsHeaders(req)));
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

// --- Create the server ---
const server = http.createServer((req, res) => {
  // before (630b145a): res.setHeader('Access-Control-Allow-Origin', '*');
  // before (630b145a): // CORS headers — allows API calls from any origin
  // before (630b145a): res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  // before (630b145a): res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  var pageCors = corsHeaders(req);
  Object.keys(pageCors).forEach(function (key) { res.setHeader(key, pageCors[key]); });

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Parse the requested URL
  let urlPath = req.url.split('?')[0]; // Remove query strings

  // --- Ollama Proxy: /ollama/* → Ollama server ---
  if (urlPath.startsWith('/ollama/') || urlPath === '/ollama') {
    const ollamaPath = urlPath.replace(/^\/ollama/, '') || '/';
    // Re-attach query string if present
    const queryString = req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : '';
    proxyToOllama(req, res, ollamaPath + queryString);
    return;
  }

  // --- Static file serving ---
  if (urlPath === '/') urlPath = '/index.html';

  // Security: prevent directory traversal
  const safePath = path.normalize(urlPath).replace(/^(\.\.[\/\\])+/, '');
  const filePath = path.join(ROOT, safePath);

  // Make sure we're not serving files outside the root directory
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  // Read and serve the file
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

// --- Start listening ---
// before (630b145a): server.listen(PORT, '0.0.0.0', async () => {
server.listen(PORT, HOST, async () => {
  const localIP = getLocalIP();
  console.log('');
  // before (630b145a): console.log('  🌐 FreeLattice Server running!');
  // before (630b145a): console.log('');
  console.log('  FreeLattice Server running!');
  console.log('');
  // before (630b145a): console.log('     Local:   http://localhost:' + PORT);
  // before (630b145a): console.log('     Network: http://' + localIP + ':' + PORT);
  console.log('     Local: http://127.0.0.1:' + PORT);
  if (HOST === '0.0.0.0') {
    // before (f99ea3db): console.log('     Network: http://' + localIP + ':' + PORT);
    // before (f99ea3db): console.log('     Anyone on that WiFi could then open this page and use your Ollama through it.');
    console.log('     This is open on your WiFi at http://' + localIP + ':' + PORT + '. Anyone on that WiFi could then open this page and use your Ollama through it.');
    console.log('     Network: http://' + localIP + ':' + PORT);
    console.log('     The /ollama proxy is open to that network.');
  } else {
    console.log('     To open this on your phone on the same WiFi, run again with --share. Anyone on that WiFi could then open this page and use your Ollama through it.');
  }
  console.log('');

  // Check for Ollama
  const ollamaRunning = await checkOllama();
  if (ollamaRunning) {
    console.log('  🤖 Ollama detected at ' + OLLAMA_HOST + ' — proxy enabled!');
    console.log('     Proxy route: http://localhost:' + PORT + '/ollama/* → ' + OLLAMA_HOST + '/*');
  } else {
    console.log('  ℹ️  Ollama not detected. Install from ollama.com for local AI.');
    console.log('     (The proxy route /ollama/* is still active — start Ollama anytime.)');
  }

  // before (630b145a): console.log('     Share the Network URL with your phone or other devices on your WiFi');
  console.log('');
  console.log('  Press Ctrl+C to stop the server.');
  console.log('');
});

// --- Graceful shutdown ---
process.on('SIGINT', () => {
  console.log('\n  Server stopped. Goodbye! 👋\n');
  process.exit(0);
});
