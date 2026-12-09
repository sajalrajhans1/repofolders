/*
 * RepoFolders: background service worker.
 *
 * - Fetches your repository list from the GitHub API. The access token never
 *   leaves this worker or ext.storage.local, and is only ever sent to
 *   api.github.com.
 * - Handles the toolbar button and keyboard shortcut.
 */
'use strict';

// Firefox's promise-based `browser` API, or Chrome's `chrome` API.
const ext = globalThis.browser || globalThis.chrome;

const API = 'https://api.github.com';
const TOKEN_KEY = 'rf_token';
const CACHE_KEY = 'rf_repo_cache';
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_PAGES = 50; // 5,000 repos

async function getToken() {
  const got = await ext.storage.local.get(TOKEN_KEY);
  return (got[TOKEN_KEY] || '').trim();
}

function headers(token) {
  const h = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function nextLink(linkHeader) {
  if (!linkHeader) return null;
  const m = linkHeader.split(',').map((s) => s.trim()).find((s) => s.endsWith('rel="next"'));
  return m ? m.slice(m.indexOf('<') + 1, m.indexOf('>')) : null;
}

function slim(r) {
  return {
    f: r.full_name,
    o: r.owner && r.owner.login,
    d: r.description || '',
    p: !!r.private,
    l: r.language || '',
    s: r.stargazers_count || 0,
    u: r.pushed_at || r.updated_at || '',
    k: !!r.fork,
    a: !!r.archived,
  };
}

class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

async function fetchAll(url, token) {
  const out = [];
  let page = 0;
  while (url && page < MAX_PAGES) {
    const res = await fetch(url, { headers: headers(token) });
    if (res.status === 401) throw new ApiError('token_invalid', 'Your GitHub token is invalid or expired.');
    if (res.status === 403 || res.status === 429) {
      const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
      const when = reset ? new Date(reset).toLocaleTimeString() : 'soon';
      throw new ApiError('rate_limited', `GitHub rate limit reached. Try again after ${when}, or add a token in settings.`);
    }
    if (res.status === 404) throw new ApiError('not_found', 'GitHub user not found.');
    if (!res.ok) throw new ApiError('http_' + res.status, `GitHub returned ${res.status}.`);
    out.push(...(await res.json()));
    url = nextLink(res.headers.get('link'));
    page++;
  }
  return out;
}

async function getRepos({ login, force }) {
  const token = await getToken();
  const cacheId = token ? 'token' : `user:${login || ''}`;
  const cached = (await ext.storage.local.get(CACHE_KEY))[CACHE_KEY];

  if (!force && cached && cached.id === cacheId && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { ...cached, authed: !!token, fromCache: true };
  }

  let raw;
  if (token) {
    raw = await fetchAll(
      `${API}/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member`,
      token
    );
  } else if (login) {
    raw = await fetchAll(`${API}/users/${encodeURIComponent(login)}/repos?per_page=100&type=owner&sort=pushed`, '');
  } else {
    return { id: cacheId, items: [], fetchedAt: Date.now(), authed: false };
  }

  const result = { id: cacheId, items: raw.map(slim), fetchedAt: Date.now() };
  await ext.storage.local.set({ [CACHE_KEY]: result });
  return { ...result, authed: !!token };
}

async function testToken(token) {
  const res = await fetch(`${API}/user`, { headers: headers(token.trim()) });
  if (res.status === 401) return { ok: false, error: 'That token was rejected by GitHub.' };
  if (!res.ok) return { ok: false, error: `GitHub returned ${res.status}.` };
  const user = await res.json();

  // Can this token actually see private repos? A fine-grained token made with
  // "All repositories" but no permissions only sees public ones.
  let privateRepos = null;
  try {
    const pr = await fetch(`${API}/user/repos?visibility=private&per_page=1`, { headers: headers(token.trim()) });
    if (pr.ok) privateRepos = (await pr.json()).length > 0;
  } catch { /* leave unknown */ }

  return {
    ok: true,
    login: user.login,
    avatar: user.avatar_url,
    privateRepos,
    fineGrained: token.trim().startsWith('github_pat_'),
  };
}

ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const run = async () => {
    switch (msg && msg.type) {
      case 'repos:get':
        return getRepos(msg);
      case 'token:test':
        return testToken(msg.token || '');
      case 'cache:clear':
        await ext.storage.local.remove(CACHE_KEY);
        return { ok: true };
      case 'options:open':
        await ext.runtime.openOptionsPage();
        return { ok: true };
      default:
        return { error: 'unknown_message' };
    }
  };
  run()
    .then(sendResponse)
    .catch((err) => sendResponse({ error: err.code || 'error', message: err.message || String(err) }));
  return true; // async response
});

async function togglePanel(tab) {
  const onGitHub = tab && tab.url && /^https:\/\/github\.com(\/|$)/.test(tab.url);
  if (!onGitHub) {
    await ext.tabs.create({ url: 'https://github.com/?repofolders=open' });
    return;
  }
  try {
    await ext.tabs.sendMessage(tab.id, { type: 'panel:toggle' });
  } catch {
    // Tab was open before the extension was installed: reload it to inject the script.
    await ext.tabs.reload(tab.id);
  }
}

ext.action.onClicked.addListener(togglePanel);

ext.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle-panel') return;
  if (!tab) [tab] = await ext.tabs.query({ active: true, currentWindow: true });
  togglePanel(tab);
});

ext.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    ext.tabs.create({ url: ext.runtime.getURL('src/options/options.html?welcome=1') });
  }
});
