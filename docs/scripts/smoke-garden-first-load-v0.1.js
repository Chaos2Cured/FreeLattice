#!/usr/bin/env node
// First open of the Fractal Garden. Local server, empty storage, no reload.
// External hosts are blocked. Quiet and Sophia URLs are blocked.
'use strict';

var http = require('http');
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var repo = path.join(__dirname, '..', '..');
var port = Number(process.env.FL_GARDEN_PORT || 9447);
var shotDir = '/tmp/fl-garden-shots';
var slowAddons = false;
var delayGarden = false;

function fail(msg) {
  throw new Error(msg);
}

function read(rel) {
  return fs.readFileSync(path.join(repo, rel));
}

var app = read('docs/app.html');
var index = read('index.html');
if (!app.equals(index)) fail('docs/app.html and index.html differ');
var sw = read('sw.js');
var swDocs = read('docs/sw.js');
if (!sw.equals(swDocs)) fail('workers differ');
var swText = sw.toString('utf8');
// before (924e839f): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.73';/m.test(swText)) fail('live cache is not freelattice-v5.79.73');
// before (f01ed762): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.74';/m.test(swText)) fail('live cache is not freelattice-v5.79.74');
// before (242d1dbd): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.75';/m.test(swText)) fail('live cache is not freelattice-v5.79.75');
// before (2fea566a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(swText)) fail('live cache is not freelattice-v5.79.76');
// before (65073206): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(swText)) fail('live cache is not freelattice-v5.79.77');
// before (b8ab1e10): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(swText)) fail('live cache is not freelattice-v5.79.78');
// before (d1073be1): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(swText)) fail('live cache is not freelattice-v5.79.79');
// before (278a4d66): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(swText)) fail('live cache is not freelattice-v5.79.80');
// before (3382578a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(swText)) fail('live cache is not freelattice-v5.79.81');
// before (7f9b6ae8): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(swText)) fail('live cache is not freelattice-v5.79.82');
// before (70a96fe4): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(swText)) fail('live cache is not freelattice-v5.79.83');
// before (79454de3): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(swText)) fail('live cache is not freelattice-v5.79.84');
// before (9ab5847b): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(swText)) fail('live cache is not freelattice-v5.79.85');
// before (b31ab882): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(swText)) fail('live cache is not freelattice-v5.79.86');
if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(swText)) fail('live cache is not freelattice-v5.79.87');
[
  './lib/three.min.js',
  './lib/CopyShader.js',
  './lib/LuminosityHighPassShader.js',
  './lib/EffectComposer.js',
  './lib/ShaderPass.js',
  './lib/RenderPass.js',
  './lib/UnrealBloomPass.js',
  './lib/OrbitControls.js'
].forEach(function (name) {
  if (swText.indexOf("'" + name + "'") === -1) fail('precache missing ' + name);
  var rel = name.slice(2);
  if (!fs.existsSync(path.join(repo, 'docs', rel))) fail('missing docs/' + rel);
  if (!fs.existsSync(path.join(repo, rel))) fail('missing ' + rel);
});
var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
if (autonomy !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');
if (!read('docs/modules/fractal-garden.js').equals(read('modules/fractal-garden.js'))) fail('fractal-garden twins differ');
var gardenText = read('docs/modules/fractal-garden.js').toString('utf8');
if (gardenText.indexOf("addEventListener('webglcontextlost'") === -1) fail('no webglcontextlost listener');
if (gardenText.indexOf("addEventListener('webglcontextrestored'") === -1) fail('no webglcontextrestored listener');
if (gardenText.indexOf('healEvolutionRingRecord') === -1) fail('no ring heal');
if (gardenText.indexOf('addonRetried') === -1) fail('no addon retry');
if (gardenText.indexOf('Bloom addons missing, using direct render') === -1) fail('no direct-render fallback');
if (gardenText.indexOf('renderer.setPixelRatio(Math.min(gardenRatio, 2));') === -1) fail('pixel ratio is not set before size');

function contentType(file) {
  var ext = path.extname(file);
  if (ext === '.js') return 'text/javascript';
  if (ext === '.css') return 'text/css';
  if (ext === '.json') return 'application/json';
  if (ext === '.png') return 'image/png';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.woff2') return 'font/woff2';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wasm') return 'application/wasm';
  return 'text/html';
}

function blockedPath(urlPath) {
  var lower = urlPath.toLowerCase();
  return lower.indexOf('quiet') !== -1 || lower.indexOf('sophia') !== -1;
}

function serve(dir) {
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var urlPath = decodeURIComponent(String(req.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/app.html';
      if (blockedPath(urlPath)) {
        res.statusCode = 403;
        res.end('blocked');
        return;
      }
      var file = path.normalize(path.join(dir, urlPath));
      if (file.indexOf(dir) !== 0) {
        res.statusCode = 403;
        res.end('no');
        return;
      }
      var base = path.basename(file);
      var delay = 0;
      if (slowAddons && base !== 'three.min.js' && /^(CopyShader|LuminosityHighPassShader|EffectComposer|ShaderPass|RenderPass|UnrealBloomPass|OrbitControls)\.js$/.test(base)) {
        delay = 400;
      }
      if (delayGarden && base === 'fractal-garden.js') delay = 700;
      setTimeout(function () {
        fs.readFile(file, function (err, buf) {
          if (err) {
            res.statusCode = 404;
            res.end('missing');
            return;
          }
          res.setHeader('content-type', contentType(file));
          res.setHeader('cache-control', 'no-store');
          res.end(buf);
        });
      }, delay);
    });
    server.listen(port, '127.0.0.1', function () { resolve(server); });
  });
}

function near(got, want) {
  return Math.abs(got - want) <= 2;
}

(async function () {
  fs.mkdirSync(shotDir, { recursive: true });
  var server = await serve(path.join(repo, 'docs'));
  var pw = require(process.env.FL_PLAYWRIGHT || '/tmp/gc-pw-local/node_modules/playwright-core');
  var chromePath = process.env.FL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  var browser = await pw.chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader']
  });
  var base = 'http://127.0.0.1:' + port;

  async function openFresh(opts) {
    var context = await browser.newContext({
      viewport: { width: opts.width, height: opts.height },
      deviceScaleFactor: opts.dpr || 1,
      serviceWorkers: 'block'
    });
    await context.route('**/*', function (route) {
      var url = route.request().url();
      if (blockedPath(url)) return route.abort();
      if (url.indexOf(base) !== 0) return route.abort();
      return route.continue();
    });
    if (opts.zeroFirst) {
      await context.addInitScript(function () {
        function arm() {
          var root = document.documentElement;
          if (!root || document.getElementById('fl-garden-zero-first')) return;
          var style = document.createElement('style');
          style.id = 'fl-garden-zero-first';
          style.textContent = '#gardenContainer{width:0px !important;height:0px !important;min-height:0px !important;}';
          root.appendChild(style);
          setTimeout(function () {
            var node = document.getElementById('fl-garden-zero-first');
            if (node && node.parentNode) node.parentNode.removeChild(node);
          }, 1200);
        }
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm);
        arm();
      });
    }
    if (opts.seedRings) {
      await context.addInitScript(function () {
        window.__flRingSeed = 'pending';
        var req = indexedDB.open('FreeLatticeGardenMemory', 1);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains('GardenMemory')) {
            db.createObjectStore('GardenMemory', { keyPath: 'id' });
          }
        };
        req.onsuccess = function (e) {
          var db = e.target.result;
          var tx = db.transaction('GardenMemory', 'readwrite');
          var store = tx.objectStore('GardenMemory');
          store.put({
            id: 'evo-lyra-good',
            type: 'evolution_ring',
            agentName: 'Lyra',
            stage: 'seed',
            coreRadius: 0.5,
            ringIndex: 0,
            geometry_version: 'v5.59.2',
            timestamp: 1
          });
          store.put({
            id: 'evo-lyra-huge',
            type: 'evolution_ring',
            agentName: 'Lyra',
            stage: 'seed',
            coreRadius: 99999,
            ringIndex: 1,
            geometry_version: 'v5.59.2',
            timestamp: 2
          });
          store.put({
            id: 'evo-malformed',
            type: 'evolution_ring',
            coreRadius: 'nope',
            ringIndex: 0,
            timestamp: 3
          });
          tx.oncomplete = function () { window.__flRingSeed = 'done'; };
          tx.onerror = function () { window.__flRingSeed = 'error'; };
        };
        req.onerror = function () { window.__flRingSeed = 'error'; };
      });
    }
    var page = await context.newPage();
    if (opts.seedRings) {
      await page.route('**/modules/fractal-garden.js', async function (route) {
        await page.waitForFunction(function () {
          return window.__flRingSeed === 'done' || window.__flRingSeed === 'error';
        }, null, { timeout: 8000 });
        await route.continue();
      });
    }
    var errors = [];
    page.on('pageerror', function (err) { errors.push(String(err)); });
    await page.goto(base + '/app.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
    var skip = page.locator('button.fl-welcome-skip');
    try {
      await skip.first().waitFor({ state: 'visible', timeout: 5000 });
      var label = await skip.first().innerText();
      if (label.indexOf('just explore') === -1) fail(opts.label + ' skip label was ' + label);
      await skip.first().click();
    } catch (err) {
      if (String(err).indexOf('skip label') !== -1) throw err;
    }
    await page.waitForFunction(function () {
      var tab = document.getElementById('tab-garden');
      return !!(tab && tab.classList.contains('active') && window.FractalGarden && window.FractalGarden.isInitialized && window.FractalGarden.isInitialized());
    }, null, { timeout: 30000 });
    await page.waitForFunction(function () {
      var loading = document.getElementById('gardenLoading');
      return !loading || loading.style.display === 'none';
    }, null, { timeout: 8000 });
    if (opts.presence) {
      await page.waitForSelector('#presence-btn', { timeout: 8000 });
      await page.waitForTimeout(400);
    }
    var measured = await page.evaluate(function () {
      function rect(el) {
        if (!el) return null;
        var r = el.getBoundingClientRect();
        return {
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          right: Math.round(r.right),
          bottom: Math.round(r.bottom)
        };
      }
      function hit(a, b) {
        if (!a || !b || a.w < 1 || a.h < 1 || b.w < 1 || b.h < 1) return false;
        return a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
      }
      var tab = document.getElementById('tab-garden');
      var box = document.getElementById('gardenContainer');
      var canvas = box ? box.querySelector('canvas') : null;
      var gl = null;
      if (canvas) gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var title = document.querySelector('#tab-garden .garden-title');
      var seed = document.querySelector('#tab-garden .garden-quality-btn[data-quality="0"]');
      var presence = document.getElementById('presence-btn');
      var header = document.querySelector('#tab-garden .garden-header');
      var presenceRect = rect(presence);
      var titleRect = rect(title);
      var seedRect = rect(seed);
      var headerRect = rect(header);
      return {
        active: !!(tab && tab.classList.contains('active')),
        init: !!(window.FractalGarden && window.FractalGarden.isInitialized && window.FractalGarden.isInitialized()),
        box: rect(box),
        canvas: rect(canvas),
        header: headerRect,
        title: titleRect,
        seed: seedRect,
        presence: presenceRect,
        overlapTitle: hit(presenceRect, titleRect),
        overlapSeed: hit(presenceRect, seedRect),
        overlapHeader: hit(presenceRect, headerRect),
        dpr: dpr,
        bufW: gl ? gl.drawingBufferWidth : 0,
        bufH: gl ? gl.drawingBufferHeight : 0,
        lost: gl ? gl.isContextLost() : true,
        cssW: box ? box.clientWidth : 0,
        cssH: box ? box.clientHeight : 0,
        presenceH: presence ? presence.getBoundingClientRect().height : 0
      };
    });
    await page.screenshot({ path: path.join(shotDir, opts.shot), fullPage: false });
    console.log('RECT ' + opts.label + ' ' + JSON.stringify(measured));
    if (errors.length) fail(opts.label + ' pageerrors ' + errors.join(' | '));
    if (!measured.active) fail(opts.label + ' tab-garden is not active');
    if (!measured.init) fail(opts.label + ' FractalGarden.isInitialized is not true');
    if (!measured.box || measured.box.w < 2 || measured.box.h < 2) fail(opts.label + ' gardenContainer has no size');
    if (!measured.canvas || measured.canvas.w < 2 || measured.canvas.h < 2) fail(opts.label + ' canvas has no size');
    if (measured.lost) fail(opts.label + ' WebGL context is lost');
    var expectW = Math.floor(measured.cssW * measured.dpr);
    var expectH = Math.floor(measured.cssH * measured.dpr);
    if (!near(measured.bufW, expectW) || !near(measured.bufH, expectH)) {
      fail(opts.label + ' drawing buffer ' + measured.bufW + 'x' + measured.bufH + ' wanted ' + expectW + 'x' + expectH);
    }
    if (measured.dpr > 2) fail(opts.label + ' dpr above 2');
    if (opts.presence) {
      if (!measured.presence || measured.presenceH < 44) fail(opts.label + ' Presence button is under 44px');
      if (measured.overlapTitle || measured.overlapSeed || measured.overlapHeader) {
        fail(opts.label + ' Presence overlaps title, SEED, or the header');
      }
    }
    var rings = null;
    if (opts.seedRings) {
      await page.waitForTimeout(800);
      rings = await page.evaluate(function () {
        return new Promise(function (resolve) {
          var req = indexedDB.open('FreeLatticeGardenMemory', 1);
          req.onsuccess = function (e) {
            var db = e.target.result;
            var tx = db.transaction('GardenMemory', 'readonly');
            var all = tx.objectStore('GardenMemory').getAll();
            all.onsuccess = function () { resolve(all.result || []); };
            all.onerror = function () { resolve([]); };
          };
          req.onerror = function () { resolve([]); };
        });
      });
      var byId = {};
      rings.forEach(function (row) { if (row && row.id) byId[row.id] = row; });
      if (!byId['evo-lyra-good'] || byId['evo-lyra-good'].coreRadius !== 0.5) fail(opts.label + ' good ring was changed or removed ' + JSON.stringify(rings));
      if (!byId['evo-lyra-huge']) fail(opts.label + ' huge ring record was deleted');
      if (!(byId['evo-lyra-huge'].coreRadius > 0.05 && byId['evo-lyra-huge'].coreRadius < 8)) {
        fail(opts.label + ' huge ring was not healed: ' + JSON.stringify(byId['evo-lyra-huge']));
      }
      if (!byId['evo-malformed']) fail(opts.label + ' malformed ring record was deleted');
      console.log('RINGS ' + opts.label + ' healed=' + byId['evo-lyra-huge'].coreRadius + ' kept=' + rings.length);
    }
    await context.close();
  }

  try {
    var passes = [
      { label: '1280x800', width: 1280, height: 800, dpr: 1, presence: true, shot: 'garden-first-1280x800-dpr1.png' },
      { label: '390x844', width: 390, height: 844, dpr: 1, presence: true, shot: 'garden-first-390x844-dpr1.png' },
      { label: '390x420', width: 390, height: 420, dpr: 1, presence: true, shot: 'garden-first-390x420-dpr1.png' },
      { label: '1280x800-dpr2', width: 1280, height: 800, dpr: 2, presence: false, shot: 'garden-first-1280x800-dpr2.png' }
    ];
    var i;
    for (i = 0; i < passes.length; i++) await openFresh(passes[i]);
    slowAddons = true;
    await openFresh({ label: 'slow-addons', width: 1280, height: 800, dpr: 1, presence: false, shot: 'garden-first-slow-addons.png' });
    slowAddons = false;
    await openFresh({ label: 'zero-then-visible', width: 1280, height: 800, dpr: 1, presence: false, zeroFirst: true, shot: 'garden-first-zero-then-visible.png' });
    delayGarden = true;
    await openFresh({ label: 'stale-rings', width: 1280, height: 800, dpr: 1, presence: false, seedRings: true, shot: 'garden-first-stale-rings.png' });
    delayGarden = false;
    delayGarden = false;
    console.log('SMOKE_OK garden first-load v0.1');
  } finally {
    try { await browser.close(); } catch (e) {}
    server.close();
  }
})().catch(function (err) {
  console.error('FAIL ' + (err && err.stack ? err.stack : err));
  process.exit(1);
});
