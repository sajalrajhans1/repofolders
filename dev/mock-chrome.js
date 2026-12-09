/*
 * A tiny fake of the chrome.* APIs RepoFolders uses, so the panel can be
 * developed in a normal browser tab (see dev/preview.html). Not shipped.
 */
(function () {
  const listeners = [];
  const areas = {};
  function area(name) {
    const mem = {};
    return (areas[name] = {
      QUOTA_BYTES: 102400,
      async get(keys) {
        if (keys == null) return { ...mem };
        const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
        const out = {};
        for (const k of list) if (k in mem) out[k] = structuredClone(mem[k]);
        return out;
      },
      async set(obj) {
        const changes = {};
        for (const [k, v] of Object.entries(obj)) {
          changes[k] = { oldValue: mem[k], newValue: structuredClone(v) };
          mem[k] = structuredClone(v);
        }
        setTimeout(() => listeners.forEach((l) => l(changes, name)), 0);
      },
      async remove(keys) {
        for (const k of [].concat(keys)) delete mem[k];
      },
      async getBytesInUse() {
        return Object.entries(mem).reduce((n, [k, v]) => n + k.length + JSON.stringify(v).length, 0);
      },
    });
  }

  const LANGS = ['TypeScript', 'JavaScript', 'Python', 'Go', 'Rust', 'Swift', 'HTML', 'Shell', 'Kotlin', ''];
  const NAMES = [
    ['portfolio-site', 'My personal website built with Astro'],
    ['dotfiles', 'Shell config, aliases and editor setup'],
    ['chat-app', 'Realtime chat with websockets'],
    ['ml-playground', 'Notebooks and experiments'],
    ['todo-cli', 'A tiny command-line todo manager'],
    ['weather-dashboard', 'React dashboard for local weather'],
    ['ios-habit-tracker', 'SwiftUI habit tracker'],
    ['rust-raytracer', 'Ray tracing in one weekend, in Rust'],
    ['go-url-shortener', 'Minimal URL shortener service'],
    ['landing-page', 'Marketing site for a side project'],
    ['discord-bot', 'Moderation bot for my server'],
    ['blog', 'Posts and drafts'],
    ['api-gateway', 'Edge gateway for internal services'],
    ['design-tokens', 'Shared colors and spacing tokens'],
    ['android-notes', 'Note-taking app in Kotlin'],
    ['scraper-tools', 'Assorted scraping scripts'],
    ['resume', 'LaTeX resume'],
    ['advent-of-code', 'Solutions, every year'],
    ['infra', 'Terraform for personal infra'],
    ['game-jam-2025', 'Entry for a weekend game jam'],
    ['old-experiments', ''],
    ['browser-extension-starter', 'Template for MV3 extensions'],
  ];
  const now = Date.now();
  const repos = NAMES.map(([n, d], i) => ({
    f: `octocat/${n}`, o: 'octocat', d, p: i % 3 === 1, l: LANGS[i % LANGS.length],
    s: (i * 37) % 140, u: new Date(now - i * 86400000 * (1 + (i % 5))).toISOString(),
    k: i === 15, a: i === 20,
  }));
  repos.push({ f: 'acme-org/billing-service', o: 'acme-org', d: 'Payments and invoices', p: true, l: 'Go', s: 12, u: new Date(now - 3600e3).toISOString(), k: false, a: false });

  window.chrome = {
    storage: {
      sync: area('sync'),
      local: area('local'),
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
    runtime: {
      getURL: (p) => '../' + p + '?t=' + Date.now(),
      getManifest: () => ({ version: '1.0.0' }),
      onMessage: { addListener() {} },
      async sendMessage(msg) {
        await new Promise((r) => setTimeout(r, 300));
        const noPrivate = !!window.__mockNoPrivate;
        if (msg.type === 'repos:get') {
          return { items: noPrivate ? repos.filter((r) => !r.p) : repos, fetchedAt: Date.now(), authed: !!window.__mockAuthed };
        }
        if (msg.type === 'token:test') {
          return { ok: true, login: 'octocat', avatar: '../icons/icon-48.png', privateRepos: !noPrivate, fineGrained: true };
        }
        return { ok: true };
      },
    },
  };
})();
