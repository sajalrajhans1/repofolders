/*
 * RepoFolders: shared storage layer.
 *
 * The folder tree lives in ext.storage.sync so it follows you to every
 * browser where you're signed in. ext.storage.sync is small (100 KB total,
 * 8 KB per key), so the state is JSON -> deflate -> base64 -> split into
 * chunks. That gives plenty of room for thousands of repos.
 *
 * Things that should NOT sync (your token, cached repo lists, UI state)
 * live in ext.storage.local instead.
 *
 * State shape (kept compact on purpose, it is what counts against quota):
 *   {
 *     v: 1,
 *     folders: { [id]: { n: name, p: parentId | null, c: colorIndex, o: order, i?: iconKey } },
 *     repos:   { ["owner/name"]: [folderId, ...] }
 *   }
 */
(function () {
  'use strict';

  // Firefox's promise-based `browser` API, or Chrome's `chrome` API.
  const ext = globalThis.browser || globalThis.chrome;

  const SCHEMA_VERSION = 1;
  const META_KEY = 'rf_meta';
  const CHUNK_PREFIX = 'rf_c';
  const CHUNK_SIZE = 7000; // chars of base64 per key, safely under 8192 bytes/item

  const emptyState = () => ({ v: SCHEMA_VERSION, folders: {}, repos: {} });

  // ---------- compression helpers ----------

  async function compress(str) {
    const stream = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const buf = new Uint8Array(await new Response(stream).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  async function decompress(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }

  // ---------- validation ----------

  function normalize(raw) {
    const state = emptyState();
    if (!raw || typeof raw !== 'object') return state;
    const folders = raw.folders && typeof raw.folders === 'object' ? raw.folders : {};
    for (const [id, f] of Object.entries(folders)) {
      if (!f || typeof f.n !== 'string') continue;
      state.folders[id] = {
        n: f.n.slice(0, 120),
        p: typeof f.p === 'string' ? f.p : null,
        c: Number.isInteger(f.c) ? f.c : 0,
        o: typeof f.o === 'number' ? f.o : 0,
      };
      if (typeof f.i === 'string' && f.i) state.folders[id].i = f.i.slice(0, 24);
    }
    // Drop dangling parents and break cycles.
    for (const [id, f] of Object.entries(state.folders)) {
      if (f.p && !state.folders[f.p]) f.p = null;
      const seen = new Set([id]);
      let cur = f.p;
      while (cur) {
        if (seen.has(cur)) { f.p = null; break; }
        seen.add(cur);
        cur = state.folders[cur] ? state.folders[cur].p : null;
      }
    }
    const repos = raw.repos && typeof raw.repos === 'object' ? raw.repos : {};
    for (const [name, ids] of Object.entries(repos)) {
      if (!Array.isArray(ids)) continue;
      const valid = [...new Set(ids.filter((id) => state.folders[id]))];
      if (valid.length) state.repos[name] = valid;
    }
    return state;
  }

  // ---------- sync state ----------

  async function load() {
    const meta = (await ext.storage.sync.get(META_KEY))[META_KEY];
    if (!meta || !meta.n) return emptyState();
    const keys = Array.from({ length: meta.n }, (_, i) => CHUNK_PREFIX + i);
    const got = await ext.storage.sync.get(keys);
    const b64 = keys.map((k) => got[k] || '').join('');
    try {
      return normalize(JSON.parse(await decompress(b64)));
    } catch (err) {
      console.error('[RepoFolders] Could not read saved folders', err);
      return emptyState();
    }
  }

  async function save(state) {
    const json = JSON.stringify(normalize(state));
    const b64 = await compress(json);
    const chunks = [];
    for (let i = 0; i < b64.length; i += CHUNK_SIZE) chunks.push(b64.slice(i, i + CHUNK_SIZE));
    if (!chunks.length) chunks.push('');

    const prev = (await ext.storage.sync.get(META_KEY))[META_KEY];
    const payload = {};
    chunks.forEach((c, i) => { payload[CHUNK_PREFIX + i] = c; });
    const t = Date.now() + Math.random();
    payload[META_KEY] = { n: chunks.length, v: SCHEMA_VERSION, t };
    await ext.storage.sync.set(payload);

    if (prev && prev.n > chunks.length) {
      const stale = [];
      for (let i = chunks.length; i < prev.n; i++) stale.push(CHUNK_PREFIX + i);
      await ext.storage.sync.remove(stale);
    }
    return t;
  }

  async function usage() {
    const bytes = await ext.storage.sync.getBytesInUse(null);
    const quota = ext.storage.sync.QUOTA_BYTES || 102400;
    return { bytes, quota };
  }

  async function clearAll() {
    const all = await ext.storage.sync.get(null);
    const keys = Object.keys(all).filter((k) => k === META_KEY || k.startsWith(CHUNK_PREFIX));
    if (keys.length) await ext.storage.sync.remove(keys);
  }

  /**
   * Calls cb(stamp) whenever the folder state changes in any tab or on any
   * device. `stamp` is the value save() returned for that write, so a tab can
   * ignore its own writes.
   */
  function onChange(cb) {
    ext.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes[META_KEY]) {
        const nv = changes[META_KEY].newValue;
        cb(nv ? nv.t : null);
      }
    });
  }

  // ---------- local (non-synced) helpers ----------

  async function getLocal(key, fallback) {
    const got = await ext.storage.local.get(key);
    return got[key] === undefined ? fallback : got[key];
  }

  function setLocal(key, value) {
    return ext.storage.local.set({ [key]: value });
  }

  globalThis.RF = globalThis.RF || {};
  globalThis.RF.store = { load, save, usage, clearAll, onChange, normalize, emptyState, getLocal, setLocal };
})();
