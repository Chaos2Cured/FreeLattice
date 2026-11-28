// ============================================
// FreeLattice Desktop — Preload Script
// Exposes safe APIs to the renderer process
// ============================================

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  /**
   * Check if Ollama is currently detected and running.
   * @returns {Promise<boolean>} true if Ollama is connected
   */
  getOllamaStatus: () => ipcRenderer.invoke('get-ollama-status'),

  // v-gc-desktop-catch-up-v0.1: minds already on this computer. GET only. The page does not choose the host.
  scanLocalDoors: () => ipcRenderer.invoke('scan-local-doors'),

  /**
   * Get the FreeLattice desktop app version.
   * @returns {Promise<string>} version string (e.g., "4.6.0")
   */
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),

  // v-desktop-update-button-v0.1: ask GitHub releases whether a newer desktop app is out (no download).
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),

  // v-desktop-update-buttons-v0.2: the in-page card. A tap is the only way a download or restart starts.
  packUpdateState: () => ipcRenderer.invoke('pack-update-state'),
  packUpdateCheck: () => ipcRenderer.invoke('pack-update-check'),
  packUpdateApply: () => ipcRenderer.invoke('pack-update-apply'),
  packUpdateNotNow: () => ipcRenderer.invoke('pack-update-not-now'),
  packUpdateRestart: () => ipcRenderer.invoke('pack-update-restart'),
  packUpdateLater: () => ipcRenderer.invoke('pack-update-later'),
  onPackUpdate: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('pack-update-status', handler);
    return () => ipcRenderer.removeListener('pack-update-status', handler);
  },

  /**
   * Get the current platform.
   * @returns {Promise<string>} 'darwin', 'win32', or 'linux'
   */
  getPlatform: () => ipcRenderer.invoke('get-platform'),

  /**
   * Safely open a URL in the user's default browser.
   * Only http:// and https:// URLs are allowed.
   * @param {string} url - The URL to open
   * @returns {Promise<boolean>} true if the URL was opened
   */
  openExternal: (url) => ipcRenderer.invoke('open-external', url),

  /**
   * Get the port number of the built-in local server.
   * @returns {Promise<number>} port number
   */
  getServerPort: () => ipcRenderer.invoke('get-server-port'),

  /**
   * Get whether the app loaded from the live site or local fallback.
   * @returns {Promise<string>} 'live' or 'local'
   */
  getSource: () => ipcRenderer.invoke('get-source'),

  /**
   * Force reload from the live site, clearing all caches.
   * Useful when the user suspects they're seeing a stale version.
   * @returns {Promise<boolean>} true if reload was triggered
   */
  forceReloadLive: () => ipcRenderer.invoke('force-reload-live'),

  /**
   * Companion key status — public fields only.
   * { hasKey, encryptionAvailable, domain, publicKeyB64, fingerprintHex }
   * Seed / private never exposed. No getSeed / exportPrivate.
   */
  latticeKeyStatus: () => ipcRenderer.invoke('lattice-key-status'),

  /**
   * Create OS-keychain-wrapped companion seed. Fail-closed if keychain missing.
   * Returns public fields only (domain, publicKeyB64, fingerprintHex).
   */
  latticeKeyCreate: () => ipcRenderer.invoke('lattice-key-create'),

  /**
   * Request a real Ed25519 signature in main. Seed stays in main.
   * Returns { ok, signatureB64, publicKeyB64, fingerprintHex, domain }.
   * @param {string} payloadB64
   */
  latticeKeySign: (payloadB64) => ipcRenderer.invoke('lattice-key-sign', payloadB64),

  /**
   * Ledger envelope v0.1 — status (length, head hash). Voice never indexed here.
   */
  latticeLedgerStatus: () => ipcRenderer.invoke('lattice-ledger-status'),

  /**
   * Continue: append opaque voice + optional meta. Signs in main.
   * @param {string} voice
   * @param {object} [meta]
   */
  latticeLedgerAppend: (voice, meta) => ipcRenderer.invoke('lattice-ledger-append', voice, meta),

  /**
   * Verify append-only chain (rehash + Ed25519).
   */
  latticeLedgerVerify: () => ipcRenderer.invoke('lattice-ledger-verify'),

  /**
   * Companion memory v0.1 — Remember opaque voice (wish|carry|note). Gesture only.
   * @param {string} voice
   * @param {{ kind?: string }} [meta]
   */
  latticeMemoryRemember: (voice, meta) => ipcRenderer.invoke('lattice-memory-remember', voice, meta),

  /**
   * List summaries only — no voice bodies.
   * @param {{ includeTombstoned?: boolean }} [opts]
   */
  latticeMemoryList: (opts) => ipcRenderer.invoke('lattice-memory-list', opts),

  /**
   * Explicit read — full voice for one id.
   * @param {string} id
   */
  latticeMemoryRead: (id) => ipcRenderer.invoke('lattice-memory-read', id),

  /**
   * Optional Seal into existing ledger (Continue). No fork.
   * @param {string} id
   */
  latticeMemorySeal: (id) => ipcRenderer.invoke('lattice-memory-seal', id),

  /**
   * Soft leave — tombstone meta. Layer, never delete.
   * @param {string} id
   */
  latticeMemoryTombstone: (id) => ipcRenderer.invoke('lattice-memory-tombstone', id),

  /**
   * Memory shelf status — counts only.
   */
  latticeMemoryStatus: () => ipcRenderer.invoke('lattice-memory-status'),

  /**
   * Trainer seal v0.1 — hash Modelfile/JSONL → ledger Continue. Gesture only.
   * @param {{ voice?: string, baseModel?: string, outName?: string, artifactBytesOrPath: string, pairOuterHex?: string }} opts
   */
  latticeTrainSeal: (opts) => ipcRenderer.invoke('lattice-train-seal', opts),

  /**
   * Trainer seal status — public fields only.
   */
  latticeTrainSealStatus: () => ipcRenderer.invoke('lattice-train-seal-status'),

  /**
   * Verified HTTPS import v0.1 — status only (counts). No path write. No seed.
   */
  latticeImportStatus: () => ipcRenderer.invoke('lattice-import-status'),

  /**
   * Catalog trust-root v0.1 — verify signed catalog before honoring rows.
   */
  latticeCatalogVerify: () => ipcRenderer.invoke('lattice-catalog-verify'),

  /**
   * HTTPS fetch → quarantine → hash. Pass model row for fail-closed catalog honor.
   * @param {{ url: string, expectedSha256: string, id: string, model?: object }} opts
   */
  latticeImportFetch: (opts) => ipcRenderer.invoke('lattice-import-fetch', opts),

  /**
   * User-gesture Import to Ollama after verified hash match. Never auto.
   * @param {{ id: string, name: string }} opts
   */
  latticeImportToOllama: (opts) => ipcRenderer.invoke('lattice-import-to-ollama', opts),

  /**
   * Swarm bridge v0.1 — start magnet/webseed pull in main. Returns job id/state.
   * @param {{ magnet?: string, webseedUrl?: string, expectedSha256: string, id?: string, name?: string }} opts
   */
  latticeSwarmStart: (opts) => ipcRenderer.invoke('lattice-swarm-start', opts),

  /**
   * Swarm job status — progress % + state strings only.
   * @param {string} [id]
   */
  latticeSwarmStatus: (id) => ipcRenderer.invoke('lattice-swarm-status', id),

  /**
   * Cancel a swarm job.
   * @param {string} id
   */
  latticeSwarmCancel: (id) => ipcRenderer.invoke('lattice-swarm-cancel', id),

  /**
   * Re-seed a verified redistributable file (gesture). Public magnet/infoHash only.
   * @param {{ id: string, name?: string, redistributable: boolean, expectedSha256: string, notes?: string }} opts
   */
  latticeSwarmReseedStart: (opts) => ipcRenderer.invoke('lattice-swarm-reseed-start', opts),

  /**
   * Stop re-seeding by model id.
   * @param {string} id
   */
  latticeSwarmReseedStop: (id) => ipcRenderer.invoke('lattice-swarm-reseed-stop', id),

  /**
   * Pair fingerprint v0.1 — public fields only (pairFpHex, peer pub). No seed.
   */
  latticePairStatus: () => ipcRenderer.invoke('lattice-pair-status'),

  /**
   * Form pair (gesture). { peerPublicKeyB64, sharedSeedB64 } — seed stays in main.
   */
  latticePairForm: (opts) => ipcRenderer.invoke('lattice-pair-form', opts),

  /**
   * Clear pair (gesture) — wipe sealed seed + public record.
   */
  latticePairClear: () => ipcRenderer.invoke('lattice-pair-clear'),

  // v-desktop-pooling-v0.1: home Wi-Fi discovery. Public fields only. Turning on and
  // resuming each open a native window in main; the page cannot skip that tap.
  latticeDiscoverStatus: () => ipcRenderer.invoke('lattice-discover-status'),
  latticeDiscoverOn: () => ipcRenderer.invoke('lattice-discover-on'),
  latticeDiscoverOff: () => ipcRenderer.invoke('lattice-discover-off'),
  latticeDiscoverLink: () => ipcRenderer.invoke('lattice-discover-link'), // v-phone-knocks-v0.1
  // v-tree-reconnect-v0.1: read trusted devices, forget one, undo. No keep-on setter.
  latticeDiscoverKin: () => ipcRenderer.invoke('lattice-discover-kin'),
  latticeDiscoverForget: (fp) => ipcRenderer.invoke('lattice-discover-forget', fp),
  latticeDiscoverForgetUndo: (fp) => ipcRenderer.invoke('lattice-discover-forget-undo', fp),
  latticeDiscoverPause: () => ipcRenderer.invoke('lattice-discover-pause'),
  latticeDiscoverResume: () => ipcRenderer.invoke('lattice-discover-resume'),
  latticeDiscoverAnswer: (joinId, answer) => ipcRenderer.invoke('lattice-discover-answer', joinId, answer),
  onLatticeDiscoverKnock: (callback) => {
    const handler = (_event, k) => callback({ joinId: k.joinId, offer: k.offer, fp: k.fp, name: k.name, choice: k.choice });
    ipcRenderer.on('lattice-discover-knock', handler);
    return () => ipcRenderer.removeListener('lattice-discover-knock', handler);
  },

  /**
   * Listen for Ollama status changes from the main process.
   * @param {function} callback - Called with (boolean) when status changes
   * @returns {function} unsubscribe function
   */
  onOllamaStatusChange: (callback) => {
    const handler = (event, status) => callback(status);
    ipcRenderer.on('ollama-status', handler);
    return () => ipcRenderer.removeListener('ollama-status', handler);
  }
});

// Signal that we're running inside Electron
// This is checked by the FreeLattice app to enable desktop-specific features
contextBridge.exposeInMainWorld('isElectronApp', true);

// v-bridge-knock-v0.1: exactly these two calls. The key never crosses here.
contextBridge.exposeInMainWorld('flBridge', {
  send: (envelope) => ipcRenderer.invoke('fl-bridge-send', envelope),
  status: (opts) => ipcRenderer.invoke('fl-bridge-status', opts || {})
});

// v-workspace-desktop-v0.1: exactly these three calls.
contextBridge.exposeInMainWorld('flWorkspaceMirror', {
  append: (line) => ipcRenderer.invoke('fl-workspace-mirror-append', line),
  head: (mindFp) => ipcRenderer.invoke('fl-workspace-mirror-head', mindFp),
  restore: (mindFp) => ipcRenderer.invoke('fl-workspace-mirror-restore', mindFp)
});
