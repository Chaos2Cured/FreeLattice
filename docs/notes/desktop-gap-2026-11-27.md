# Desktop gap, 2026-11-27

A note for the next mind. Citations are from origin/main bc1d1ab7 after the One Mind chip merged as cc1ea315. This file does not change the app a visitor sees.

## Online and offline

Online, desktop/main.js sets LIVE_URL to https://freelattice.com/app.html at line 53. A current install loads today's web app from that address, including the front door and the One Mind sheet.

Offline, startLocalServer() at desktop/main.js line 351 serves desktop/app/. In git that folder is desktop/app/.gitkeep only. desktop/build-and-release.sh copies the committed site into desktop/app/ when someone packs. It copies docs/app.html (around line 60), docs/sw.js (around line 78), and tracked files under docs/modules, docs/css, docs/lib, and docs/assets (the loop that starts near line 104). The root modules/ copy runs first. The docs/ copy runs last, so the site copy wins. That script still does this. This pull request does not change it.

The last named pack commit in this repo is b8da846 (Desktop 5.8.3, pull request 342). At that commit the live cache name is freelattice-v5.79.46. From b8da846 to bc1d1ab7 is 52 commits, and 26 of those touch docs/app.html, index.html, the workers, or docs/modules. On bc1d1ab7 the live cache name is freelattice-v5.79.49. desktop/package.json is still 5.8.3. This pull request does not bump it, does not cut a pack, and does not change auto-update, signing, or release settings. The pack file list is explicit, so this pull request adds local-scan.js to that list. A packed app cannot load a main-process file that is left off it.

## The scan

docs/modules/fl-connect.js scanLocalDoors lists minds already on this computer by fetch from the page. The sheet calls it from flMindSheetScan in index.html (the same function is in docs/app.html).

desktop/main.js checkOllama() around line 191 only asks port 11434 for /api/tags, and it uses OLLAMA_HOSTNAME. preload.js getOllamaStatus and the ipcMain handler get-ollama-status only return yes or no. OLLAMA_DOORS, proxyToOllama, and the session bypass stay on that one port. They are not widened here.

A page on freelattice.com can fail to read another local door from the browser. The shell can read 127.0.0.1 directly. This pull request adds desktop/local-scan.js and a scan-local-doors IPC beside getOllamaStatus. The handler does not take a host from the page. FlConnect.scanLocalDoors prefers that IPC when the shell offers it. A normal browser keeps the fetch path.

The scan is GET only. It does not download, pull, or import. It does not call latticeImportToOllama or latticeSwarmStart. It does not open POST /api/pull.

## A path that 404s

docs/library/DESKTOP_PACKS_WIN_LINUX_v0.1.md is the file. The site serves library pages at /library/, so /docs/library/DESKTOP_PACKS_WIN_LINUX_v0.1.md 404s and /library/DESKTOP_PACKS_WIN_LINUX_v0.1.md is the live path. This pull request does not rewrite links.
