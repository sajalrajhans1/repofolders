'use strict';

// Firefox's promise-based `browser` API, or Chrome's `chrome` API.
const ext = globalThis.browser || globalThis.chrome;

const { store } = globalThis.RF;
const $ = (id) => document.getElementById(id);

const TOKEN_KEY = 'rf_token';
const HIDE_LAUNCHER = 'rf_hide_launcher';

function setMsg(el, text, kind = '') {
  el.textContent = text;
  el.className = 'msg ' + kind;
}

function confirmDialog(title, body, okText) {
  const dlg = $('confirm');
  $('confirm-title').textContent = title;
  $('confirm-body').textContent = body;
  $('confirm-ok').textContent = okText;
  dlg.showModal();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
  });
}

// ---------------------------------------------------------------- token

async function showTokenState() {
  const token = await store.getLocal(TOKEN_KEY, '');
  const status = $('token-status');
  if (!token) {
    $('no-private').hidden = true;
    $('connected').hidden = true;
    $('token-form').hidden = false;
    status.textContent = 'Public repos only';
    status.className = 'status';
    return;
  }
  const res = await ext.runtime.sendMessage({ type: 'token:test', token });
  if (res && res.ok) {
    $('connected').hidden = false;
    $('token-form').hidden = true;
    $('login').textContent = '@' + res.login;
    $('avatar').src = res.avatar;
    const noPrivate = res.privateRepos === false;
    $('no-private').hidden = !noPrivate;
    status.textContent = noPrivate ? 'Public repos only' : 'Connected';
    status.className = noPrivate ? 'status warn-pill' : 'status ok';
  } else {
    $('no-private').hidden = true;
    $('connected').hidden = true;
    $('token-form').hidden = false;
    status.textContent = 'Token problem';
    status.className = 'status bad';
    setMsg($('token-msg'), (res && (res.error || res.message)) || 'Could not reach GitHub.', 'bad');
  }
}

$('token-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const token = $('token').value.trim();
  const msg = $('token-msg');
  if (!token) return setMsg(msg, 'Paste a token first.', 'bad');
  $('save-token').disabled = true;
  setMsg(msg, 'Checking with GitHub…');
  try {
    const res = await ext.runtime.sendMessage({ type: 'token:test', token });
    if (!res || !res.ok) {
      setMsg(msg, (res && (res.error || res.message)) || 'Could not reach GitHub.', 'bad');
      return;
    }
    await store.setLocal(TOKEN_KEY, token);
    await ext.runtime.sendMessage({ type: 'cache:clear' });
    $('token').value = '';
    setMsg(msg, '');
    await showTokenState();
  } finally {
    $('save-token').disabled = false;
  }
});

$('recheck').addEventListener('click', async () => {
  $('recheck').disabled = true;
  await ext.runtime.sendMessage({ type: 'cache:clear' });
  await showTokenState();
  $('recheck').disabled = false;
  // Tell open GitHub tabs to reload the repo list.
  await store.setLocal('rf_repo_refresh', Date.now());
});

$('remove-token').addEventListener('click', async () => {
  await ext.storage.local.remove(TOKEN_KEY);
  await ext.runtime.sendMessage({ type: 'cache:clear' });
  await showTokenState();
});

// ---------------------------------------------------------------- panel prefs

$('show-launcher').addEventListener('change', (e) => store.setLocal(HIDE_LAUNCHER, !e.target.checked));

$('shortcuts').addEventListener('click', async () => {
  try {
    await ext.tabs.create({ url: 'chrome://extensions/shortcuts' });
  } catch {
    // Firefox: shortcuts live under about:addons → gear menu → Manage Extension Shortcuts.
    $('shortcut-help').hidden = false;
  }
});

async function showShortcut() {
  try {
    const cmds = await ext.commands.getAll();
    const c = cmds.find((x) => x.name === 'toggle-panel');
    $('shortcut').textContent = (c && c.shortcut) || 'Not set';
  } catch { /* commands API unavailable in some browsers */ }
}

const THEME_KEY = 'rf_theme';

function applyTheme(pref) {
  if (pref === 'light' || pref === 'dark') document.documentElement.dataset.theme = pref;
  else delete document.documentElement.dataset.theme;
}

document.querySelectorAll('input[name="theme"]').forEach((r) =>
  r.addEventListener('change', () => {
    store.setLocal(THEME_KEY, r.value);
    applyTheme(r.value);
  })
);

async function showTheme() {
  const pref = await store.getLocal(THEME_KEY, 'auto');
  const radio = document.querySelector(`input[name="theme"][value="${pref}"]`) || document.querySelector('input[name="theme"][value="auto"]');
  radio.checked = true;
  applyTheme(pref);
}

// ---------------------------------------------------------------- data

async function showData() {
  const state = await store.load();
  $('n-folders').textContent = Object.keys(state.folders).length;
  $('n-repos').textContent = Object.keys(state.repos).length;
  try {
    const { bytes, quota } = await store.usage();
    const pct = Math.min(100, (bytes / quota) * 100);
    $('usage-bar').style.width = Math.max(pct, 1.5) + '%';
    $('usage-bar').className = pct > 85 ? 'hot' : '';
    $('usage-text').textContent = `${(bytes / 1024).toFixed(1)} KB of ${(quota / 1024).toFixed(0)} KB sync storage`;
  } catch { /* getBytesInUse unsupported */ }
}

$('export').addEventListener('click', async () => {
  const state = await store.load();
  const blob = new Blob([JSON.stringify({ app: 'repofolders', exportedAt: new Date().toISOString(), ...state }, null, 2)], {
    type: 'application/json',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `repofolders-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const msg = $('data-msg');
  try {
    const parsed = JSON.parse(await file.text());
    const state = store.normalize(parsed);
    const nf = Object.keys(state.folders).length;
    if (!nf) return setMsg(msg, "That file doesn't contain any RepoFolders folders.", 'bad');
    const ok = await confirmDialog(
      'Replace your folders?',
      `This replaces your current folders with the ${nf} folders in the backup. Export a backup first if you want to keep what you have.`,
      'Replace'
    );
    if (!ok) return;
    await store.save(state);
    setMsg(msg, `Imported ${nf} folders.`, 'ok');
    showData();
  } catch (err) {
    setMsg(msg, 'Could not read that file: ' + err.message, 'bad');
  }
});

$('reset').addEventListener('click', async () => {
  const ok = await confirmDialog(
    'Delete all folders?',
    'This removes every folder on all your synced browsers. Your repositories on GitHub are not touched. This cannot be undone, so consider exporting a backup first.',
    'Delete all'
  );
  if (!ok) return;
  await store.clearAll();
  setMsg($('data-msg'), 'All folders deleted.', 'ok');
  showData();
});

// ---------------------------------------------------------------- boot

(async function init() {
  $('version').textContent = 'v' + ext.runtime.getManifest().version;
  if (new URLSearchParams(location.search).get('welcome')) $('welcome').hidden = false;
  $('show-launcher').checked = !(await store.getLocal(HIDE_LAUNCHER, false));
  showShortcut();
  showTheme();
  showData();
  showTokenState();
  store.onChange(showData);
})();
