/*
 * RepoFolders: the folder panel injected into github.com.
 *
 * Everything renders inside a Shadow DOM, so GitHub's styles can't leak in and
 * ours can't leak out. Rendering is deliberately simple: state -> HTML string,
 * with event delegation through data-action attributes.
 */
(function () {
  'use strict';

  // Firefox's promise-based `browser` API, or Chrome's `chrome` API.
  const ext = globalThis.browser || globalThis.chrome;

  if (window.__repoFoldersLoaded) return;
  window.__repoFoldersLoaded = true;

  const { store, icon, strokeIcon, folderIcons } = globalThis.RF;

  // ---------------------------------------------------------------- constants

  const COLORS = [
    { name: 'Blue', hex: '#4493f8' },
    { name: 'Green', hex: '#3fb950' },
    { name: 'Yellow', hex: '#d4a72c' },
    { name: 'Orange', hex: '#f0883e' },
    { name: 'Red', hex: '#f85149' },
    { name: 'Pink', hex: '#db61a2' },
    { name: 'Purple', hex: '#a371f7' },
    { name: 'Gray', hex: '#8b949e' },
  ];

  const LANG_COLORS = {
    JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5', HTML: '#e34c26', CSS: '#663399',
    Java: '#b07219', Go: '#00ADD8', Rust: '#dea584', 'C++': '#f34b7d', C: '#555555', 'C#': '#178600',
    Ruby: '#701516', PHP: '#4F5D95', Swift: '#F05138', Kotlin: '#A97BFF', Shell: '#89e051',
    Dart: '#00B4AB', Vue: '#41b883', 'Jupyter Notebook': '#DA5B0B', Svelte: '#ff3e00', Lua: '#000080',
    Dockerfile: '#384d54', SCSS: '#c6538c', Astro: '#ff5a03', MDX: '#fcb32c', 'Objective-C': '#438eff',
    Scala: '#c22d40', Elixir: '#6e4a7e', Haskell: '#5e5086', R: '#198CE7', PowerShell: '#012456',
    Solidity: '#AA6746', Zig: '#ec915c', Nix: '#7e7eff', Makefile: '#427819', HCL: '#844FBA',
  };

  // First path segments that are GitHub pages, not users/orgs.
  const RESERVED = new Set([
    'settings', 'notifications', 'explore', 'marketplace', 'pulls', 'issues', 'topics', 'trending',
    'collections', 'sponsors', 'organizations', 'orgs', 'new', 'login', 'logout', 'signup', 'search',
    'features', 'pricing', 'about', 'codespaces', 'copilot', 'dashboard', 'stars', 'watching', 'apps',
    'site', 'security', 'customer-stories', 'enterprise', 'team', 'readme', 'events', 'github-copilot',
  ]);

  const LOCAL = {
    open: 'rf_panel_open',
    expanded: 'rf_expanded',
    hideLauncher: 'rf_hide_launcher',
    dismissedTokenTip: 'rf_dismissed_token_tip',
    dismissedPrivateTip: 'rf_dismissed_private_tip',
    dismissedFilingTip: 'rf_dismissed_filing_tip',
    theme: 'rf_theme', // auto | light | dark
  };

  const THEMES = ['auto', 'light', 'dark'];
  const THEME_LABEL = { auto: 'Theme: match GitHub', light: 'Theme: light', dark: 'Theme: dark' };

  // -------------------------------------------------------------------- state

  let data = store.emptyState();
  const ownStamps = new Set();
  let saveTimer = null;

  const repos = { items: [], map: new Map(), authed: false, loading: false, error: null, fetchedAt: 0 };

  const ui = {
    open: false,
    view: 'folders', // folders | unfiled | all
    query: '',
    sort: 'pushed', // pushed | name
    expanded: new Set(),
    selected: new Set(),
    editing: null, // folder id being renamed
    editingIsNew: false,
    menu: null, // { folderId, x, y }
    picker: null, // { repos: [], checked: Map<id, 'all'|'some'|'none'>, newName }
    confirm: null, // { title, body, action, danger }
    toast: null, // { text, undo }
    hideLauncher: false,
    dismissedTokenTip: false,
    dismissedPrivateTip: false,
    dismissedFilingTip: false,
    themePref: 'auto',
    login: '',
    currentRepo: null,
  };

  // ------------------------------------------------------------------ helpers

  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const keyOf = (fullName) => fullName.toLowerCase();

  function timeAgo(iso) {
    if (!iso) return '';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now';
    const units = [['y', 31536000], ['mo', 2592000], ['w', 604800], ['d', 86400], ['h', 3600], ['m', 60]];
    for (const [u, n] of units) if (s >= n) return `${Math.floor(s / n)}${u} ago`;
    return 'just now';
  }

  function detectLogin() {
    const m = document.querySelector('meta[name="user-login"]');
    return (m && m.content) || '';
  }

  function detectCurrentRepo() {
    const nwo = document.querySelector('meta[name="octolytics-dimension-repository_nwo"]');
    if (nwo && nwo.content && nwo.content.includes('/')) return nwo.content;
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && !RESERVED.has(parts[0].toLowerCase()) && !parts[0].startsWith('.')) {
      // Only trust the URL if the page looks like a repo page.
      if (document.querySelector('#repository-container-header, [data-pjax="#repo-content-pjax-container"]')) {
        return `${parts[0]}/${parts[1]}`;
      }
    }
    return null;
  }

  function parseRepoUrl(url) {
    try {
      const u = new URL(url, location.origin);
      if (u.hostname !== 'github.com') return null;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length < 2 || RESERVED.has(parts[0].toLowerCase())) return null;
      return `${parts[0]}/${parts[1].replace(/\.git$/, '')}`;
    } catch {
      return null;
    }
  }

  function isDark() {
    const bg = getComputedStyle(document.body).backgroundColor;
    const m = bg && bg.match(/\d+(\.\d+)?/g);
    if (!m || m.length < 3) return matchMedia('(prefers-color-scheme: dark)').matches;
    if (m.length === 4 && Number(m[3]) === 0) return matchMedia('(prefers-color-scheme: dark)').matches;
    const [r, g, b] = m.map(Number);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
  }

  // -------------------------------------------------------------- data model

  /** Stored repo key ("Owner/Name" as first saved) for a name, case-insensitively. */
  function storedKey(fullName) {
    const k = keyOf(fullName);
    for (const name of Object.keys(data.repos)) if (keyOf(name) === k) return name;
    return null;
  }

  function foldersOf(fullName) {
    const k = storedKey(fullName);
    return k ? data.repos[k] : [];
  }

  function childFolders(parentId) {
    return Object.entries(data.folders)
      .filter(([, f]) => (f.p || null) === (parentId || null))
      .sort(([, a], [, b]) => (a.o || 0) - (b.o || 0) || byName(a.n, b.n))
      .map(([id]) => id);
  }

  const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

  /** Order value that puts a new folder at the end of its parent. */
  function nextOrder(d, parentId) {
    let max = -1;
    for (const f of Object.values(d.folders)) if ((f.p || null) === (parentId || null)) max = Math.max(max, f.o || 0);
    return max + 1;
  }

  /**
   * Put folder `id` inside `parentId` at position `index` among its siblings,
   * and renumber that sibling list 0..n so the order is stable.
   */
  function placeFolder(d, id, parentId, index) {
    const siblings = Object.entries(d.folders)
      .filter(([fid, f]) => fid !== id && (f.p || null) === (parentId || null))
      .sort(([, a], [, b]) => (a.o || 0) - (b.o || 0) || byName(a.n, b.n))
      .map(([fid]) => fid);
    const at = Math.max(0, Math.min(index, siblings.length));
    siblings.splice(at, 0, id);
    d.folders[id].p = parentId || null;
    siblings.forEach((fid, i) => { d.folders[fid].o = i; });
  }

  function reposIn(folderId) {
    return Object.keys(data.repos)
      .filter((name) => data.repos[name].includes(folderId))
      .sort((a, b) => repoLabel(a).localeCompare(repoLabel(b), undefined, { sensitivity: 'base' }));
  }

  function descendants(folderId) {
    const out = [];
    const walk = (id) => childFolders(id).forEach((c) => { out.push(c); walk(c); });
    walk(folderId);
    return out;
  }

  function deepCount(folderId) {
    const ids = new Set([folderId, ...descendants(folderId)]);
    let n = 0;
    for (const list of Object.values(data.repos)) if (list.some((id) => ids.has(id))) n++;
    return n;
  }

  function folderPath(folderId) {
    const out = [];
    let cur = folderId;
    while (cur && data.folders[cur]) { out.unshift(data.folders[cur].n); cur = data.folders[cur].p; }
    return out.join(' / ');
  }

  /** The folder's icon (custom or the default folder shape), tinted with its color. */
  function folderGlyph(f, size = 16) {
    return f.i && folderIcons.keys.includes(f.i) ? strokeIcon(f.i, size) : icon('folder', size);
  }

  function repoLabel(fullName) {
    const [owner, name] = fullName.split('/');
    return ui.login && owner.toLowerCase() === ui.login.toLowerCase() ? name : fullName;
  }

  function repoInfo(fullName) {
    return repos.map.get(keyOf(fullName)) || null;
  }

  function addRepoToFolder(d, fullName, folderId) {
    const k = storedKeyIn(d, fullName) || canonicalName(fullName);
    const list = d.repos[k] || (d.repos[k] = []);
    if (!list.includes(folderId)) list.push(folderId);
  }

  function removeRepoFromFolder(d, fullName, folderId) {
    const k = storedKeyIn(d, fullName);
    if (!k) return;
    d.repos[k] = d.repos[k].filter((id) => id !== folderId);
    if (!d.repos[k].length) delete d.repos[k];
  }

  function storedKeyIn(d, fullName) {
    const k = keyOf(fullName);
    for (const name of Object.keys(d.repos)) if (keyOf(name) === k) return name;
    return null;
  }

  /** Prefer GitHub's own capitalisation when we know it. */
  function canonicalName(fullName) {
    const info = repoInfo(fullName);
    return info ? info.f : fullName;
  }

  // ------------------------------------------------------------- persistence

  function commit(mutate, { undoText } = {}) {
    const before = structuredClone(data);
    mutate(data);
    data = store.normalize(data);
    scheduleSave();
    if (undoText) showToast(undoText, () => { data = before; scheduleSave(); render(); });
    render();
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      saveTimer = null;
      try {
        const stamp = await store.save(data);
        ownStamps.add(stamp);
      } catch (err) {
        console.error('[RepoFolders] save failed', err);
        const quota = /quota/i.test(String(err && err.message));
        showToast(quota
          ? 'Sync storage is full. Export a backup in settings, then tidy up unused folders.'
          : 'Could not sync your folders. Changes are kept in this tab for now.');
      }
    }, 350);
  }

  store.onChange(async (stamp) => {
    if (stamp && ownStamps.has(stamp)) { ownStamps.delete(stamp); return; }
    if (saveTimer) return; // a local edit is about to be saved; it wins
    data = await store.load();
    render();
  });

  async function loadRepos(force = false) {
    repos.loading = true;
    repos.error = null;
    render();
    try {
      const res = await ext.runtime.sendMessage({ type: 'repos:get', login: ui.login, force });
      if (res && res.error) {
        repos.error = res.message || 'Could not load repositories.';
      } else if (res) {
        repos.items = res.items || [];
        repos.map = new Map(repos.items.map((r) => [keyOf(r.f), r]));
        repos.authed = !!res.authed;
        repos.fetchedAt = res.fetchedAt || Date.now();
      }
    } catch (err) {
      repos.error = 'The extension was updated. Reload this page to keep using it.';
    }
    repos.loading = false;
    render();
  }

  // ----------------------------------------------------------------- shadow

  const host = document.createElement('div');
  host.id = 'repofolders-root';
  host.style.cssText = 'all: initial; position: fixed; z-index: 2147483000; top: 0; left: 0; width: 0; height: 0;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>:host{all:initial}</style>
    <div class="rf" data-theme="light">
      <button class="launcher" data-action="toggle" title="RepoFolders (Alt+Shift+F)" aria-label="Open RepoFolders">
        ${icon('folder', 16)}
      </button>
      <aside class="panel" role="complementary" aria-label="RepoFolders">
        <header class="hd"></header>
        <section class="current"></section>
        <div class="tools">
          <label class="search">
            ${icon('search', 16)}
            <input type="search" placeholder="Search folders and repos" spellcheck="false" />
          </label>
          <nav class="tabs" role="tablist"></nav>
        </div>
        <div class="notice"></div>
        <main class="body" tabindex="-1"></main>
        <footer class="bulk"></footer>
        <div class="drop-sheet" aria-hidden="true"></div>
        <div class="toast" role="status" aria-live="polite"></div>
      </aside>
      <div class="layer"></div>
    </div>`;

  const $ = (sel) => root.querySelector(sel);
  const el = {
    rf: $('.rf'), panel: $('.panel'), hd: $('.hd'), current: $('.current'), tabs: $('.tabs'),
    search: $('.search input'), notice: $('.notice'), body: $('.body'), bulk: $('.bulk'),
    toast: $('.toast'), layer: $('.layer'), launcher: $('.launcher'), sheet: $('.drop-sheet'),
  };

  async function injectStyles() {
    try {
      const css = await (await fetch(ext.runtime.getURL('src/content/panel.css'))).text();
      const style = document.createElement('style');
      style.textContent = css;
      root.prepend(style);
    } catch (err) {
      console.error('[RepoFolders] could not load styles', err);
    }
  }

  // ------------------------------------------------------------------ render

  function render() {
    el.rf.dataset.theme = ui.themePref === 'auto' ? (isDark() ? 'dark' : 'light') : ui.themePref;
    el.rf.classList.toggle('open', ui.open);
    el.launcher.hidden = ui.hideLauncher && !ui.open;
    if (!ui.open) { renderLayer(); return; }

    renderHeader();
    renderCurrent();
    renderTabs();
    renderNotice();
    const scroll = el.body.scrollTop;
    el.body.innerHTML = ui.view === 'folders' ? renderFolders() : renderList();
    el.body.scrollTop = scroll;
    renderBulk();
    renderLayer();

    if (ui.editing) {
      const input = root.querySelector('.rename');
      if (input && root.activeElement !== input) { input.focus(); input.select(); }
    }
  }

  function renderHeader() {
    const nFolders = Object.keys(data.folders).length;
    const nFiled = Object.keys(data.repos).length;
    el.hd.innerHTML = `
      <div class="brand">
        <span class="logo">${icon('folder', 16)}</span>
        <div class="titles">
          <strong>RepoFolders</strong>
          <span class="sub">${nFolders} folder${nFolders === 1 ? '' : 's'} · ${nFiled} filed</span>
        </div>
      </div>
      <div class="hd-actions">
        <button class="icon-btn" data-action="new-folder" title="New folder">${icon('plus', 16)}</button>
        <button class="icon-btn ${repos.loading ? 'spin' : ''}" data-action="refresh" title="Refresh repository list">${icon('sync', 16)}</button>
        <button class="icon-btn" data-action="theme" title="${THEME_LABEL[ui.themePref]} (click to change)">${strokeIcon(ui.themePref === 'auto' ? 'auto' : ui.themePref === 'dark' ? 'moon' : 'sun', 16)}</button>
        <button class="icon-btn" data-action="settings" title="Settings">${icon('gear', 16)}</button>
        <button class="icon-btn" data-action="toggle" title="Close (Esc)">${icon('x', 16)}</button>
      </div>`;
  }

  function renderCurrent() {
    const name = ui.currentRepo;
    if (!name) { el.current.innerHTML = ''; el.current.hidden = true; return; }
    el.current.hidden = false;
    const ids = foldersOf(name);
    const chips = ids.length
      ? ids.map((id) => chip(id)).join('')
      : '<span class="muted small">Not in any folder yet</span>';
    el.current.innerHTML = `
      <div class="cur-top">
        <span class="eyebrow">This repository</span>
        <button class="btn btn-sm btn-primary" data-action="pick" data-repo="${esc(name)}">
          ${icon(ids.length ? 'pencil' : 'plus', 14)} ${ids.length ? 'Edit folders' : 'Add to folder'}
        </button>
      </div>
      <div class="cur-name">${icon(repoInfo(name) && repoInfo(name).p ? 'lock' : 'repo', 16, 'muted')}<span>${esc(name)}</span></div>
      <div class="chips">${chips}</div>`;
  }

  function chip(folderId) {
    const f = data.folders[folderId];
    if (!f) return '';
    return `<button class="chip" data-action="reveal" data-folder="${folderId}" title="${esc(folderPath(folderId))}">
      <span class="chip-ic" style="color:${COLORS[f.c % COLORS.length].hex}">${folderGlyph(f, 12)}</span>${esc(f.n)}</button>`;
  }

  function counts() {
    const all = allRepoNames();
    const unfiled = all.filter((n) => !foldersOf(n).length);
    return { all: all.length, unfiled: unfiled.length };
  }

  function renderTabs() {
    const c = counts();
    const tab = (id, label, n) =>
      `<button role="tab" aria-selected="${ui.view === id}" class="tab ${ui.view === id ? 'on' : ''}" data-action="view" data-view="${id}">
        ${label}${n == null ? '' : `<span class="count">${n}</span>`}</button>`;
    el.tabs.innerHTML =
      tab('folders', 'Folders', null) + tab('unfiled', 'Unfiled', c.unfiled) + tab('all', 'All repos', c.all);
  }

  function renderNotice() {
    let html = '';
    if (repos.error) {
      html = `<div class="banner danger"><span>${esc(repos.error)}</span>
        <button class="link" data-action="refresh">Retry</button></div>`;
    } else if (!repos.authed && !repos.loading && !ui.dismissedTokenTip && repos.fetchedAt) {
      html = `<div class="banner">
        ${icon('lock', 16)}
        <span>Showing public repos only. <button class="link" data-action="settings">Add a token</button> to include your private repos.</span>
        <button class="icon-btn sm" data-action="dismiss-tip" title="Dismiss">${icon('x', 14)}</button></div>`;
    } else if (repos.authed && !repos.loading && repos.fetchedAt && !repos.items.some((r) => r.p) && !ui.dismissedPrivateTip) {
      html = `<div class="banner warn">
        ${icon('lock', 16)}
        <span>Your token isn't showing any private repos. It probably needs the <strong>Metadata</strong> permission. <button class="link" data-action="settings">See how to fix it</button></span>
        <button class="icon-btn sm" data-action="dismiss-private-tip" title="Dismiss">${icon('x', 14)}</button></div>`;
    } else if (!ui.login && !repos.authed && !repos.loading) {
      html = `<div class="banner">Sign in to GitHub, or <button class="link" data-action="settings">add a token</button>, to load your repositories.</div>`;
    }
    el.notice.innerHTML = html;
  }

  // ---------- folders view

  function matches(text) {
    return !ui.query || text.toLowerCase().includes(ui.query);
  }

  function repoMatches(name) {
    if (!ui.query) return true;
    const info = repoInfo(name);
    return matches(name) || (info && matches(info.d || ''));
  }

  /** In search mode: does this folder (or anything under it) match? */
  function folderVisible(id) {
    if (!ui.query) return true;
    if (matches(data.folders[id].n)) return true;
    if (reposIn(id).some(repoMatches)) return true;
    return childFolders(id).some(folderVisible);
  }

  function renderFolders() {
    const top = childFolders(null);
    if (!top.length) {
      return `<div class="empty">
        <div class="empty-art">${icon('folder', 40)}</div>
        <h3>Organize your repositories</h3>
        <p>Create folders, nest them as deep as you like, and drag repos in from the <em>Unfiled</em> tab. You can also drag repo links straight from GitHub.</p>
        <button class="btn btn-primary" data-action="new-folder">${icon('plus', 16)} New folder</button>
      </div>`;
    }
    const rows = top.filter(folderVisible).map((id) => renderFolder(id, 0)).join('');
    const unfiled = counts().unfiled;
    const callout = unfiled && !ui.query ? `
      <button class="callout" data-action="go-unfiled">
        <span class="callout-ic">${icon('inbox', 16)}</span>
        <span class="callout-text"><strong>${unfiled} repo${unfiled === 1 ? '' : 's'} not in a folder yet</strong>
          <span>Click to start adding them to folders</span></span>
        <span class="callout-go">${icon('chevronRight', 16)}</span>
      </button>` : '';
    return callout + `<div class="tree" role="tree">${rows || `<div class="empty small"><p>No folders or repos match “${esc(ui.query)}”.</p></div>`}</div>
      <div class="root-drop" data-drop="root">Drop a folder here to move it to the top level</div>`;
  }

  function renderFolder(id, depth) {
    const f = data.folders[id];
    const searching = !!ui.query;
    const open = searching || ui.expanded.has(id);
    const kids = childFolders(id).filter(folderVisible);
    const items = reposIn(id).filter((n) => !searching || repoMatches(n) || matches(f.n));
    const color = COLORS[f.c % COLORS.length].hex;
    const editing = ui.editing === id;
    const n = deepCount(id);

    const name = editing
      ? `<input class="rename" value="${esc(f.n)}" maxlength="120" data-folder="${id}" aria-label="Folder name" />`
      : `<span class="f-name">${esc(f.n)}</span>`;

    let html = `
      <div class="row folder ${open ? 'open' : ''}" role="treeitem" aria-expanded="${open}" style="--d:${depth}"
           draggable="${editing ? 'false' : 'true'}" data-drag-folder="${id}" data-drop="${id}"
           data-action="${editing ? '' : 'toggle-folder'}" data-folder="${id}">
        <span class="chev">${icon('chevronRight', 12)}</span>
        <span class="f-icon" style="color:${color}">${folderGlyph(f)}</span>
        ${name}
        <span class="badge">${n}</span>
        <span class="row-actions">
          <button class="icon-btn sm" data-action="new-sub" data-folder="${id}" title="New subfolder">${icon('plus', 14)}</button>
          <button class="icon-btn sm" data-action="menu" data-folder="${id}" title="More">${icon('kebab', 14)}</button>
        </span>
      </div>`;

    if (open) {
      html += kids.map((k) => renderFolder(k, depth + 1)).join('');
      html += items.map((name) => renderRepoRow(name, depth + 1, id)).join('');
      if (!kids.length && !items.length && !searching) {
        html += `<div class="row ghost" style="--d:${depth + 1}">Empty. Drag repos here, or use <em>Add to folder</em> on a repo.</div>`;
      }
    }
    return html;
  }

  function renderRepoRow(name, depth, folderId) {
    const info = repoInfo(name);
    const lang = info && info.l;
    return `
      <a class="row repo" href="https://github.com/${esc(name)}" style="--d:${depth}" draggable="true"
         data-drag-repo="${esc(name)}" data-from="${folderId || ''}" title="${esc(info && info.d ? info.d : name)}">
        <span class="chev"></span>
        <span class="r-icon">${icon(info && info.p ? 'lock' : 'repo', 16)}</span>
        <span class="r-name">${labelHtml(name)}</span>
        ${lang ? `<span class="lang-dot" title="${esc(lang)}" style="--c:${LANG_COLORS[lang] || '#8b949e'}"></span>` : ''}
        <span class="row-actions">
          <button class="icon-btn sm" data-action="pick" data-repo="${esc(name)}" title="Add to another folder">${icon('folderOutline', 14)}</button>
          ${folderId ? `<button class="icon-btn sm" data-action="unfile" data-repo="${esc(name)}" data-folder="${folderId}" title="Remove from this folder">${icon('x', 14)}</button>` : ''}
        </span>
      </a>`;
  }

  function labelHtml(name) {
    const label = repoLabel(name);
    if (label === name) {
      const [o, r] = name.split('/');
      return `<span class="owner">${esc(o)}/</span>${esc(r)}`;
    }
    return esc(label);
  }

  // ---------- list views

  function allRepoNames() {
    const names = new Map();
    for (const r of repos.items) names.set(keyOf(r.f), r.f);
    for (const n of Object.keys(data.repos)) if (!names.has(keyOf(n))) names.set(keyOf(n), n);
    return [...names.values()];
  }

  function listNames() {
    let names = allRepoNames();
    if (ui.view === 'unfiled') names = names.filter((n) => !foldersOf(n).length);
    names = names.filter(repoMatches);
    names.sort((a, b) => {
      if (ui.sort === 'name') return repoLabel(a).localeCompare(repoLabel(b), undefined, { sensitivity: 'base' });
      const ua = (repoInfo(a) || {}).u || '';
      const ub = (repoInfo(b) || {}).u || '';
      return ub.localeCompare(ua);
    });
    return names;
  }

  function renderList() {
    const names = listNames();
    if (repos.loading && !repos.items.length) {
      return `<div class="skeleton">${'<div class="sk-row"></div>'.repeat(8)}</div>`;
    }
    const allSelected = names.length && names.every((n) => ui.selected.has(n));
    const head = `
      <div class="list-head">
        <label class="check">
          <input type="checkbox" data-action="select-all" ${allSelected ? 'checked' : ''} ${names.length ? '' : 'disabled'} />
          <span>${names.length} repo${names.length === 1 ? '' : 's'}</span>
        </label>
        <select data-action="sort" aria-label="Sort">
          <option value="pushed" ${ui.sort === 'pushed' ? 'selected' : ''}>Recently pushed</option>
          <option value="name" ${ui.sort === 'name' ? 'selected' : ''}>Name</option>
        </select>
      </div>`;

    if (!names.length) {
      const msg = ui.query
        ? `No repos match “${esc(ui.query)}”.`
        : ui.view === 'unfiled'
          ? 'Every repository is in a folder. Nicely done.'
          : 'No repositories loaded yet.';
      return head + `<div class="empty small"><div class="empty-art sm">${icon(ui.view === 'unfiled' ? 'check' : 'repo', 24)}</div><p>${msg}</p></div>`;
    }

    const tip = !ui.dismissedFilingTip && Object.keys(data.folders).length ? `
      <div class="howto">
        <div class="howto-hd"><strong>Putting repos in folders</strong>
          <button class="icon-btn sm" data-action="dismiss-filing-tip" title="Got it">${icon('x', 14)}</button></div>
        <ol>
          <li>Click <span class="kbd-btn">${icon('plus', 10)} Add to folder</span> on any repo and choose folders.</li>
          <li>Or tick several repos, then use <strong>Add to folder</strong> at the bottom.</li>
          <li>Or drag a repo by its ${icon('grabber', 12)} handle. Your folders pop up to drop it on.</li>
        </ol>
      </div>` : '';
    const noFolders = !Object.keys(data.folders).length ? `
      <div class="howto">
        <div class="howto-hd"><strong>Create a folder first</strong></div>
        <p>Then you can add these repos to it.</p>
        <button class="btn btn-sm btn-primary" data-action="new-folder">${icon('plus', 14)} New folder</button>
      </div>` : '';
    return noFolders + tip + head + `<div class="cards">${names.map(renderCard).join('')}</div>`;
  }

  function renderCard(name) {
    const info = repoInfo(name);
    const ids = foldersOf(name);
    const sel = ui.selected.has(name);
    const meta = [];
    if (info) {
      if (info.l) meta.push(`<span><span class="lang-dot" style="--c:${LANG_COLORS[info.l] || '#8b949e'}"></span>${esc(info.l)}</span>`);
      if (info.s) meta.push(`<span>${icon('star', 12)} ${info.s}</span>`);
      if (info.k) meta.push(`<span>${icon('forked', 12)} Fork</span>`);
      if (info.a) meta.push(`<span>${icon('archive', 12)} Archived</span>`);
      if (info.u) meta.push(`<span>${timeAgo(info.u)}</span>`);
    }
    return `
      <div class="card ${sel ? 'sel' : ''}" draggable="true" data-drag-repo="${esc(name)}" data-from="">
        <input type="checkbox" class="card-check" data-action="select" data-repo="${esc(name)}" ${sel ? 'checked' : ''} aria-label="Select ${esc(name)}" />
        <div class="card-main">
          <div class="card-top">
            <a class="card-name" href="https://github.com/${esc(name)}">${labelHtml(name)}</a>
            ${info && info.p ? '<span class="pill">Private</span>' : info ? '<span class="pill">Public</span>' : ''}
          </div>
          ${info && info.d ? `<p class="desc">${esc(info.d)}</p>` : ''}
          <div class="card-foot">
            <div class="card-foot-l">
              ${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}
              ${ids.length ? `<div class="chips">${ids.map(chip).join('')}</div>` : ''}
            </div>
            <button class="btn btn-xs ${ids.length ? '' : 'btn-accent'}" data-action="pick" data-repo="${esc(name)}">
              ${icon(ids.length ? 'pencil' : 'plus', 12)} ${ids.length ? 'Folders' : 'Add to folder'}
            </button>
          </div>
        </div>
        <span class="grip" title="Drag onto a folder">${icon('grabber', 16)}</span>
      </div>`;
  }

  function renderBulk() {
    const n = ui.selected.size;
    el.bulk.hidden = !n || ui.view === 'folders';
    if (el.bulk.hidden) { el.bulk.innerHTML = ''; return; }
    el.bulk.innerHTML = `
      <span><strong>${n}</strong> selected</span>
      <div class="bulk-actions">
        <button class="btn btn-sm" data-action="clear-selection">Clear</button>
        <button class="btn btn-sm btn-primary" data-action="pick-selected">${icon('folder', 14)} Add to folder</button>
      </div>`;
  }

  // ---------- overlays: menu, picker, confirm

  function renderLayer() {
    let html = '';
    if (ui.menu) html += renderMenu();
    if (ui.picker) html += renderPicker();
    if (ui.confirm) html += renderConfirm();
    el.layer.innerHTML = html;
    el.layer.classList.toggle('active', !!html);
    if (ui.picker) {
      const input = root.querySelector('.picker-new input');
      if (ui.picker.focusNew && input) { input.focus(); ui.picker.focusNew = false; }
    }
  }

  function renderMenu() {
    const f = data.folders[ui.menu.folderId];
    if (!f) return '';
    const swatches = COLORS.map((c, i) =>
      `<button class="swatch ${f.c === i ? 'on' : ''}" style="--c:${c.hex}" data-action="color" data-color="${i}" title="${c.name}" aria-label="${c.name}"></button>`
    ).join('');
    const sibs = childFolders(f.p);
    const isFirst = sibs[0] === ui.menu.folderId;
    const isLast = sibs[sibs.length - 1] === ui.menu.folderId;
    const iconChoices = ['', ...folderIcons.keys].map((k) => {
      const label = k ? folderIcons.label(k) : 'Folder';
      const on = (f.i || '') === k;
      return `<button class="icon-choice ${on ? 'on' : ''}" data-action="set-icon" data-icon="${k}" title="${label}" aria-label="${label}">${k ? strokeIcon(k, 16) : icon('folder', 16)}</button>`;
    }).join('');
    return `
      <div class="scrim clear" data-action="close-layer"></div>
      <div class="menu" style="top:${ui.menu.y}px; left:${ui.menu.x}px" role="menu">
        <button role="menuitem" data-action="rename" data-folder="${ui.menu.folderId}">${icon('pencil', 14)} Rename</button>
        <button role="menuitem" data-action="new-sub" data-folder="${ui.menu.folderId}">${icon('plus', 14)} New subfolder</button>
        <div class="menu-row">
          <button data-action="move-up" data-folder="${ui.menu.folderId}" ${isFirst ? 'disabled' : ''} title="Move up">${strokeIcon('arrowUp', 14)} Up</button>
          <button data-action="move-down" data-folder="${ui.menu.folderId}" ${isLast ? 'disabled' : ''} title="Move down">${strokeIcon('arrowDown', 14)} Down</button>
          <button data-action="sort-level" data-folder="${ui.menu.folderId}" title="Sort this folder and the folders next to it A–Z">${strokeIcon('sortAz', 14)} A–Z</button>
        </div>
        <div class="menu-sep"></div>
        <div class="menu-label">Color</div>
        <div class="swatches">${swatches}</div>
        <div class="menu-label">Icon</div>
        <div class="icon-grid" style="--c:${COLORS[f.c % COLORS.length].hex}">${iconChoices}</div>
        <div class="menu-sep"></div>
        <button role="menuitem" class="danger" data-action="delete" data-folder="${ui.menu.folderId}">${icon('trash', 14)} Delete folder</button>
      </div>`;
  }

  function renderPicker() {
    const p = ui.picker;
    const rows = [];
    const walk = (parent, depth) => {
      for (const id of childFolders(parent)) {
        const f = data.folders[id];
        const st = p.checked.get(id) || 'none';
        rows.push(`
          <button class="pick-row ${st}" style="--d:${depth}" data-action="pick-toggle" data-folder="${id}" role="checkbox" aria-checked="${st === 'all' ? 'true' : st === 'some' ? 'mixed' : 'false'}">
            <span class="box">${st === 'all' ? icon('check', 12) : st === 'some' ? icon('dash', 12) : ''}</span>
            <span class="f-icon" style="color:${COLORS[f.c % COLORS.length].hex}">${folderGlyph(f)}</span>
            <span class="f-name">${esc(f.n)}</span>
          </button>`);
        walk(id, depth + 1);
      }
    };
    walk(null, 0);
    const title = p.repos.length === 1 ? esc(repoLabel(p.repos[0])) : `${p.repos.length} repositories`;
    return `
      <div class="scrim" data-action="close-layer"></div>
      <div class="dialog picker" role="dialog" aria-label="Choose folders">
        <div class="dlg-hd">
          <div><span class="eyebrow">Choose folders for</span><h3>${title}</h3></div>
          <button class="icon-btn" data-action="close-layer" title="Close">${icon('x', 16)}</button>
        </div>
        <div class="picker-list">${rows.join('') || '<p class="muted small pad">No folders yet. Create one below.</p>'}</div>
        <form class="picker-new" data-form="picker-new">
          ${icon('folderOutline', 16, 'muted')}
          <input placeholder="New folder name" maxlength="120" value="${esc(p.newName || '')}" />
          <button class="btn btn-sm" type="submit">Create</button>
        </form>
        <div class="dlg-ft">
          <button class="btn" data-action="close-layer">Cancel</button>
          <button class="btn btn-primary" data-action="pick-apply">Save</button>
        </div>
      </div>`;
  }

  function renderConfirm() {
    const c = ui.confirm;
    return `
      <div class="scrim" data-action="close-layer"></div>
      <div class="dialog confirm" role="alertdialog" aria-label="${esc(c.title)}">
        <div class="dlg-hd"><h3>${esc(c.title)}</h3></div>
        <p class="dlg-body">${c.body}</p>
        <div class="dlg-ft">
          <button class="btn" data-action="close-layer">Cancel</button>
          <button class="btn ${c.danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm-yes">${esc(c.cta || 'OK')}</button>
        </div>
      </div>`;
  }

  // ---------- toast

  let toastTimer = null;
  function showToast(text, undo) {
    ui.toast = { text, undo };
    el.toast.innerHTML = `<span>${esc(text)}</span>${undo ? '<button class="link" data-action="undo">Undo</button>' : ''}`;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undo ? 6000 : 4000);
  }
  function hideToast() {
    el.toast.classList.remove('show');
    ui.toast = null;
  }

  // ----------------------------------------------------------------- actions

  function setOpen(open) {
    ui.open = open;
    store.setLocal(LOCAL.open, open);
    if (open && !repos.fetchedAt && !repos.loading) loadRepos();
    render();
  }

  function createFolder(parentId, name) {
    const id = newId();
    commit((d) => { d.folders[id] = { n: name || 'New folder', p: parentId || null, c: parentId ? d.folders[parentId].c : 0, o: nextOrder(d, parentId) }; });
    if (parentId) expand(parentId);
    return id;
  }

  function startNewFolder(parentId) {
    ui.view = 'folders';
    ui.query = '';
    el.search.value = '';
    const id = createFolder(parentId, 'New folder');
    ui.editing = id;
    ui.editingIsNew = true;
    render();
    const row = root.querySelector(`[data-drag-folder="${id}"]`);
    if (row) row.scrollIntoView({ block: 'nearest' });
  }

  function finishRename(input, cancel) {
    const id = input.dataset.folder;
    const wasNew = ui.editingIsNew;
    ui.editing = null;
    ui.editingIsNew = false;
    const value = input.value.trim();
    if (cancel) {
      if (wasNew) commit((d) => { delete d.folders[id]; });
      else render();
      return;
    }
    if (value && data.folders[id] && value !== data.folders[id].n) commit((d) => { d.folders[id].n = value; });
    else render();
  }

  function expand(id) {
    let cur = id;
    while (cur && data.folders[cur]) { ui.expanded.add(cur); cur = data.folders[cur].p; }
    store.setLocal(LOCAL.expanded, [...ui.expanded]);
  }

  function toggleFolder(id) {
    if (ui.expanded.has(id)) ui.expanded.delete(id);
    else ui.expanded.add(id);
    store.setLocal(LOCAL.expanded, [...ui.expanded]);
    render();
  }

  function askDelete(id) {
    const f = data.folders[id];
    const subs = descendants(id).length;
    const n = deepCount(id);
    const parts = [];
    if (subs) parts.push(`<strong>${subs}</strong> subfolder${subs === 1 ? '' : 's'}`);
    if (n) parts.push(`<strong>${n}</strong> filed repo${n === 1 ? '' : 's'}`);
    const body = parts.length
      ? `This removes ${parts.join(' and ')} from your folders. Nothing changes on GitHub, and you can undo right after.`
      : 'The folder is empty. Nothing changes on GitHub.';
    ui.confirm = {
      title: `Delete “${f.n}”?`, body, cta: 'Delete folder', danger: true,
      action: () => {
        const all = [id, ...descendants(id)];
        commit((d) => {
          for (const fid of all) delete d.folders[fid];
          for (const name of Object.keys(d.repos)) {
            d.repos[name] = d.repos[name].filter((x) => !all.includes(x));
            if (!d.repos[name].length) delete d.repos[name];
          }
        }, { undoText: `Deleted “${f.n}”` });
      },
    };
    renderLayer();
  }

  function openPicker(names) {
    const checked = new Map();
    for (const id of Object.keys(data.folders)) {
      const n = names.filter((name) => foldersOf(name).includes(id)).length;
      checked.set(id, n === 0 ? 'none' : n === names.length ? 'all' : 'some');
    }
    ui.picker = { repos: names, checked, initial: new Map(checked), newName: '' };
    ui.menu = null;
    renderLayer();
  }

  function applyPicker() {
    const p = ui.picker;
    const changes = [...p.checked].filter(([id, st]) => st !== p.initial.get(id));
    ui.picker = null;
    if (!changes.length) { renderLayer(); return; }
    const many = p.repos.length > 1;
    commit((d) => {
      for (const [id, st] of changes) {
        for (const name of p.repos) {
          if (st === 'all') addRepoToFolder(d, name, id);
          else if (st === 'none') removeRepoFromFolder(d, name, id);
        }
      }
    }, { undoText: many ? `Updated ${p.repos.length} repos` : 'Folders updated' });
    const added = changes.filter(([, st]) => st === 'all').map(([id]) => id);
    added.forEach(expand);
    if (many) ui.selected.clear();
    render();
  }

  /**
   * Move a folder relative to a target folder.
   * zone: 'inside' (last child), 'before' / 'after' (sibling), 'first' (first child).
   * target null means the top level.
   */
  function moveFolder(id, targetId, zone = 'inside') {
    if (id === targetId) return;
    if (targetId && descendants(id).includes(targetId)) {
      showToast("A folder can't go inside its own subfolder.");
      return;
    }
    let parent;
    let index;
    if (!targetId) {
      parent = null;
      index = Infinity;
    } else if (zone === 'before' || zone === 'after') {
      parent = data.folders[targetId].p || null;
      const sibs = childFolders(parent).filter((x) => x !== id);
      index = sibs.indexOf(targetId) + (zone === 'after' ? 1 : 0);
    } else {
      parent = targetId;
      index = zone === 'first' ? 0 : Infinity;
    }
    const name = data.folders[id].n;
    const before = JSON.stringify(childFolders(data.folders[id].p)) + (data.folders[id].p || '');
    commit((d) => placeFolder(d, id, parent, index));
    const after = JSON.stringify(childFolders(data.folders[id].p)) + (data.folders[id].p || '');
    if (before === after) return; // nothing changed
    showToast(`Moved “${name}”`, undoFor(id));
    if (parent) expand(parent);
    render();
  }

  // Undo for moves: remember the order snapshot taken just before the move.
  let lastMoveSnapshot = null;
  function undoFor() {
    const snap = lastMoveSnapshot;
    return () => { if (snap) { data = snap; scheduleSave(); render(); } };
  }

  function moveBy(id, delta) {
    const f = data.folders[id];
    const sibs = childFolders(f.p);
    const i = sibs.indexOf(id);
    const j = i + delta;
    if (j < 0 || j >= sibs.length) return;
    lastMoveSnapshot = structuredClone(data);
    commit((d) => placeFolder(d, id, f.p, j));
  }

  function sortLevel(id) {
    const parent = data.folders[id].p || null;
    lastMoveSnapshot = structuredClone(data);
    commit((d) => {
      const sibs = Object.entries(d.folders).filter(([, f]) => (f.p || null) === parent)
        .sort(([, a], [, b]) => byName(a.n, b.n));
      sibs.forEach(([fid], i) => { d.folders[fid].o = i; });
    });
    showToast('Sorted A–Z', undoFor());
  }

  function dropRepos(names, targetId, fromId) {
    commit((d) => {
      for (const name of names) {
        if (fromId && fromId !== targetId) removeRepoFromFolder(d, name, fromId);
        addRepoToFolder(d, name, targetId);
      }
    }, { undoText: `${fromId ? 'Moved' : 'Added'} ${names.length === 1 ? repoLabel(names[0]) : names.length + ' repos'} to “${data.folders[targetId].n}”` });
    expand(targetId);
    ui.selected.clear();
    render();
  }

  function reveal(folderId) {
    ui.view = 'folders';
    ui.query = '';
    el.search.value = '';
    expand(folderId);
    render();
    const row = root.querySelector(`[data-drag-folder="${folderId}"]`);
    if (row) {
      row.scrollIntoView({ block: 'center' });
      row.classList.add('flash');
      setTimeout(() => row.classList.remove('flash'), 1200);
    }
  }

  const actions = {
    toggle: () => setOpen(!ui.open),
    'new-folder': () => startNewFolder(null),
    'new-sub': (t) => { ui.menu = null; startNewFolder(t.dataset.folder); },
    refresh: () => loadRepos(true),
    settings: () => ext.runtime.sendMessage({ type: 'options:open' }),
    view: (t) => { ui.view = t.dataset.view; ui.selected.clear(); render(); el.body.scrollTop = 0; },
    'toggle-folder': (t) => toggleFolder(t.dataset.folder),
    menu: (t) => {
      const r = t.getBoundingClientRect();
      const x = Math.min(r.right - 248, window.innerWidth - 256);
      const y = Math.max(8, Math.min(r.bottom + 4, window.innerHeight - 380));
      ui.menu = { folderId: t.dataset.folder, x: Math.max(8, x), y };
      renderLayer();
    },
    rename: (t) => { ui.menu = null; ui.editing = t.dataset.folder; ui.editingIsNew = false; render(); },
    color: (t) => {
      const id = ui.menu.folderId;
      commit((d) => { d.folders[id].c = Number(t.dataset.color); });
    },
    'move-up': (t) => moveBy(t.dataset.folder, -1),
    'move-down': (t) => moveBy(t.dataset.folder, 1),
    'sort-level': (t) => { ui.menu = null; sortLevel(t.dataset.folder); },
    'set-icon': (t) => {
      const id = ui.menu.folderId;
      const key = t.dataset.icon;
      commit((d) => { if (key) d.folders[id].i = key; else delete d.folders[id].i; });
    },
    theme: () => {
      ui.themePref = THEMES[(THEMES.indexOf(ui.themePref) + 1) % THEMES.length];
      store.setLocal(LOCAL.theme, ui.themePref);
      render();
      showToast(THEME_LABEL[ui.themePref]);
    },
    delete: (t) => { ui.menu = null; askDelete(t.dataset.folder); },
    'close-layer': () => { ui.menu = null; ui.picker = null; ui.confirm = null; renderLayer(); },
    'confirm-yes': () => { const a = ui.confirm.action; ui.confirm = null; renderLayer(); a(); },
    pick: (t) => openPicker([t.dataset.repo]),
    'pick-selected': () => openPicker([...ui.selected]),
    'pick-toggle': (t) => {
      const id = t.dataset.folder;
      const st = ui.picker.checked.get(id);
      ui.picker.checked.set(id, st === 'all' ? 'none' : 'all');
      renderLayer();
    },
    'pick-apply': applyPicker,
    unfile: (t) => {
      const { repo, folder } = t.dataset;
      commit((d) => removeRepoFromFolder(d, repo, folder), { undoText: `Removed ${repoLabel(repo)} from “${data.folders[folder].n}”` });
    },
    select: (t) => {
      const name = t.dataset.repo;
      if (t.checked) ui.selected.add(name);
      else ui.selected.delete(name);
      render();
    },
    'select-all': (t) => {
      const names = listNames();
      if (t.checked) names.forEach((n) => ui.selected.add(n));
      else ui.selected.clear();
      render();
    },
    'clear-selection': () => { ui.selected.clear(); render(); },
    reveal: (t) => reveal(t.dataset.folder),
    undo: () => { const u = ui.toast && ui.toast.undo; hideToast(); if (u) u(); },
    'dismiss-private-tip': () => { ui.dismissedPrivateTip = true; store.setLocal(LOCAL.dismissedPrivateTip, true); render(); },
    'dismiss-filing-tip': () => { ui.dismissedFilingTip = true; store.setLocal(LOCAL.dismissedFilingTip, true); render(); },
    'go-unfiled': () => { ui.view = 'unfiled'; ui.selected.clear(); render(); el.body.scrollTop = 0; },
    'dismiss-tip': () => { ui.dismissedTokenTip = true; store.setLocal(LOCAL.dismissedTokenTip, true); render(); },
  };

  // ------------------------------------------------------------------ events

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-action]');
    if (!t || !root.contains(t)) return;
    const name = t.dataset.action;
    if (!name || name === 'sort') return;
    if (t.tagName === 'INPUT' && t.type === 'checkbox') {
      e.stopPropagation();
      actions[name] && actions[name](t);
      return;
    }
    // Buttons inside links / rows shouldn't trigger the row.
    e.preventDefault();
    e.stopPropagation();
    if (actions[name]) actions[name](t);
  });

  root.addEventListener('change', (e) => {
    if (e.target.matches('select[data-action="sort"]')) { ui.sort = e.target.value; render(); }
  });

  root.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.dataset.form === 'picker-new') {
      const input = e.target.querySelector('input');
      const name = input.value.trim();
      if (!name) return;
      const id = newId();
      commit((d) => { d.folders[id] = { n: name, p: null, c: Object.keys(d.folders).length % COLORS.length, o: nextOrder(d, null) }; });
      ui.picker.checked.set(id, 'all');
      ui.picker.initial.set(id, 'none');
      ui.picker.newName = '';
      ui.picker.focusNew = true;
      renderLayer();
    }
  });

  root.addEventListener('input', (e) => {
    if (e.target === el.search) {
      ui.query = e.target.value.trim().toLowerCase();
      render();
    } else if (ui.picker && e.target.closest('.picker-new')) {
      ui.picker.newName = e.target.value;
    }
  });

  root.addEventListener('keydown', (e) => {
    if (e.target.classList.contains('rename')) {
      if (e.key === 'Enter') { e.preventDefault(); finishRename(e.target, false); }
      else if (e.key === 'Escape') { e.preventDefault(); finishRename(e.target, true); }
      e.stopPropagation();
      return;
    }
    if (e.target === el.search && e.key === 'Escape' && el.search.value) {
      el.search.value = ''; ui.query = ''; render(); e.stopPropagation(); return;
    }
    if (e.key === 'Escape') {
      if (ui.menu || ui.picker || ui.confirm) actions['close-layer']();
      else if (ui.open) setOpen(false);
      e.stopPropagation();
    }
    // Keep GitHub's global hotkeys (like "s" or "t") from firing while typing in the panel.
    if (e.target.matches('input, textarea, select')) e.stopPropagation();
  }, true);

  root.addEventListener('focusout', (e) => {
    if (e.target.classList && e.target.classList.contains('rename') && ui.editing) {
      finishRename(e.target, false);
    }
  });

  // Focus can drop back to the page after a re-render, so also listen on the document.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !ui.open || e.defaultPrevented) return;
    if (ui.menu || ui.picker || ui.confirm) {
      actions['close-layer']();
      e.stopPropagation();
    } else if (document.activeElement === host) {
      setOpen(false);
    }
  }, true);

  // ---------- drag and drop

  let drag = null; // { kind: 'repo'|'folder', names?, from?, id? }

  root.addEventListener('dragstart', (e) => {
    const folderRow = e.target.closest && e.target.closest('[data-drag-folder]');
    const repoRow = e.target.closest && e.target.closest('[data-drag-repo]');
    if (repoRow) {
      const name = repoRow.dataset.dragRepo;
      const names = ui.selected.has(name) && ui.view !== 'folders' ? [...ui.selected] : [name];
      drag = { kind: 'repo', names, from: repoRow.dataset.from || null };
      e.dataTransfer.setData('text/uri-list', `https://github.com/${name}`);
      e.dataTransfer.effectAllowed = 'copyMove';
      if (names.length > 1) setDragBadge(e, `${names.length} repos`);
    } else if (folderRow) {
      drag = { kind: 'folder', id: folderRow.dataset.dragFolder };
      e.dataTransfer.setData('text/plain', data.folders[drag.id].n);
      e.dataTransfer.effectAllowed = 'move';
    }
    if (drag) el.panel.classList.add('dragging', `dragging-${drag.kind}`);
    if (drag && drag.kind === 'repo' && ui.view !== 'folders') showDropSheet(drag.names.length);
  });

  function setDragBadge(e, text) {
    const b = document.createElement('div');
    b.textContent = text;
    b.style.cssText = 'position:fixed;top:-100px;left:-100px;padding:4px 10px;border-radius:999px;background:#1f6feb;color:#fff;font:600 12px -apple-system,Segoe UI,sans-serif;';
    document.body.appendChild(b);
    e.dataTransfer.setDragImage(b, 10, 10);
    setTimeout(() => b.remove(), 0);
  }

  function showDropSheet(n) {
    const rows = [];
    const walk = (parent, depth) => {
      for (const id of childFolders(parent)) {
        const f = data.folders[id];
        rows.push(`<div class="ds-row" data-drop="${id}" style="--d:${depth}">
          <span class="f-icon" style="color:${COLORS[f.c % COLORS.length].hex}">${folderGlyph(f)}</span>
          <span class="f-name">${esc(f.n)}</span></div>`);
        walk(id, depth + 1);
      }
    };
    walk(null, 0);
    el.sheet.innerHTML = `
      <div class="ds-hd">Drop ${n === 1 ? 'it' : `${n} repos`} on a folder</div>
      <div class="ds-list">${rows.join('') || '<p class="muted small pad">No folders yet. Create one first.</p>'}</div>`;
    el.sheet.classList.add('show');
  }

  function endDrag() {
    el.sheet.classList.remove('show');
    drag = null;
    el.panel.classList.remove('dragging', 'dragging-repo', 'dragging-folder');
    clearDropMarks();
  }
  root.addEventListener('dragend', endDrag);
  document.addEventListener('pointermove', (e) => { if (drag && e.buttons === 0) endDrag(); }, true);

  let hoverTimer = null;
  root.addEventListener('dragover', (e) => {
    const target = e.target.closest && e.target.closest('[data-drop]');
    if (!target) return;
    const externalLink = !drag && e.dataTransfer.types.includes('text/uri-list');
    if (target.dataset.drop === 'root' && (!drag || drag.kind !== 'folder')) return;
    if (!drag && !externalLink) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = drag && drag.kind === 'repo' && !drag.from ? 'copy' : externalLink ? 'copy' : 'move';
    const zone = dropZone(e, target);
    const cls = zone === 'before' ? 'drop-before' : zone === 'after' ? 'drop-after' : 'drop-over';
    if (!target.classList.contains(cls)) {
      clearDropMarks();
      target.classList.add(cls);
      // Hovering over a closed folder while dragging opens it.
      clearTimeout(hoverTimer);
      const id = target.dataset.drop;
      if (id !== 'root' && target.classList.contains('folder') && !ui.expanded.has(id)) {
        hoverTimer = setTimeout(() => { if (target.classList.contains('drop-over')) { expand(id); render(); } }, 700);
      }
    }
  });

  function clearDropMarks() {
    root.querySelectorAll('.drop-over, .drop-before, .drop-after').forEach((n) => n.classList.remove('drop-over', 'drop-before', 'drop-after'));
  }

  /**
   * Where a dragged folder would land on a folder row: the top quarter means
   * "above", the bottom quarter "below", and the middle "inside".
   * Repos always go inside.
   */
  function dropZone(e, target) {
    if (!drag || drag.kind !== 'folder' || !target.classList.contains('folder')) return 'inside';
    const r = target.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    if (y < 0.28) return 'before';
    if (y > 0.72) {
      // Below an open folder with visible children is visually its first child.
      const id = target.dataset.drop;
      return ui.expanded.has(id) && childFolders(id).length ? 'first' : 'after';
    }
    return 'inside';
  }

  root.addEventListener('dragleave', (e) => {
    const target = e.target.closest && e.target.closest('[data-drop]');
    if (target && !target.contains(e.relatedTarget)) target.classList.remove('drop-over', 'drop-before', 'drop-after');
  });

  root.addEventListener('drop', (e) => {
    const target = e.target.closest && e.target.closest('[data-drop]');
    if (!target) return;
    e.preventDefault();
    const dest = target.dataset.drop;
    const d = drag;
    const zone = dropZone(e, target);
    endDrag();
    if (d && d.kind === 'folder') {
      lastMoveSnapshot = structuredClone(data);
      moveFolder(d.id, dest === 'root' ? null : dest, zone);
    } else if (d && d.kind === 'repo' && dest !== 'root') {
      dropRepos(d.names, dest, d.from);
    } else if (!d && dest !== 'root') {
      // A repo link dragged in from the GitHub page itself.
      const urls = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '')
        .split(/\s+/).filter(Boolean);
      const names = [...new Set(urls.map(parseRepoUrl).filter(Boolean))];
      if (names.length) dropRepos(names, dest, null);
      else showToast("That link isn't a GitHub repository.");
    }
  });

  // Let the page's own repo links be dragged onto the panel without the panel being "busy".
  // Browsers already handle that: nothing else needed.

  // ---------------------------------------------------------- page watching

  let lastUrl = '';
  function onNavigate() {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    const login = detectLogin();
    const loginChanged = login !== ui.login;
    ui.login = login;
    ui.currentRepo = detectCurrentRepo();
    if (new URLSearchParams(location.search).get('repofolders') === 'open' && !ui.open) setOpen(true);
    if (loginChanged && ui.open) loadRepos();
    else render();
  }

  document.addEventListener('turbo:load', onNavigate);
  document.addEventListener('turbo:render', onNavigate);
  window.addEventListener('popstate', onNavigate);
  setInterval(onNavigate, 600);

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
  new MutationObserver(render).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-color-mode', 'data-dark-theme', 'data-light-theme'],
  });

  ext.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'panel:toggle') setOpen(!ui.open);
  });

  ext.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[LOCAL.hideLauncher]) { ui.hideLauncher = !!changes[LOCAL.hideLauncher].newValue; render(); }
    if (changes[LOCAL.theme]) { ui.themePref = changes[LOCAL.theme].newValue || 'auto'; render(); }
    if (changes.rf_repo_refresh && ui.open) loadRepos(true);
    if (changes.rf_token) { repos.fetchedAt = 0; if (ui.open) loadRepos(true); }
  });

  // -------------------------------------------------------------------- boot

  async function boot() {
    await injectStyles();
    (document.body || document.documentElement).appendChild(host);
    const [state, open, expanded, hideLauncher, dismissed, theme, dismissedPrivate, dismissedFiling] = await Promise.all([
      store.load(),
      store.getLocal(LOCAL.open, false),
      store.getLocal(LOCAL.expanded, []),
      store.getLocal(LOCAL.hideLauncher, false),
      store.getLocal(LOCAL.dismissedTokenTip, false),
      store.getLocal(LOCAL.theme, 'auto'),
      store.getLocal(LOCAL.dismissedPrivateTip, false),
      store.getLocal(LOCAL.dismissedFilingTip, false),
    ]);
    ui.dismissedPrivateTip = dismissedPrivate;
    ui.dismissedFilingTip = dismissedFiling;
    ui.themePref = THEMES.includes(theme) ? theme : 'auto';
    data = state;
    ui.expanded = new Set(expanded);
    ui.hideLauncher = hideLauncher;
    ui.dismissedTokenTip = dismissed;
    ui.open = open;
    onNavigate();
    if (ui.open) loadRepos();
    render();
  }

  boot();
})();
