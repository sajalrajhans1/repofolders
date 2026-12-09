# AGENTS.md

Guidance for AI coding agents working on RepoFolders. Human contributors should read [CONTRIBUTING.md](CONTRIBUTING.md), which has the same rules in more detail.

## What this is

A Manifest V3 browser extension that adds a folder panel to github.com. It's plain JavaScript, HTML and CSS with **no build step and no dependencies**. Keep it that way: don't add npm packages, bundlers, frameworks or TypeScript.

## Map

- `src/content/content.js`: the panel. State → HTML string render, with event delegation through `data-action` attributes and an `actions` table.
- `src/content/panel.css`: panel styles, inside a Shadow DOM. Theme colors are CSS variables on `.rf` and `.rf[data-theme="dark"]`.
- `src/content/icons.js`: Octicon paths (`icon()`) and stroke folder icons (`strokeIcon()`, `FOLDER_ICONS`).
- `src/shared/storage.js`: the synced folder tree (compress → base64 → chunk). Shared by the panel and the settings page.
- `src/background.js`: GitHub API calls and the repo cache. It's the only code that reads the token.
- `src/options/`: the settings page.
- `scripts/build.mjs`: generates `dist/chrome` and `dist/firefox`.

## Rules

1. Use the `ext` alias (`globalThis.browser || globalThis.chrome`), never bare `chrome.*`, so Firefox keeps working.
2. Escape all user and API text with `esc()` before it goes into HTML.
3. The token stays in `storage.local` and `background.js`. Never send data anywhere except `api.github.com`, and never add analytics.
4. Stored data shape: folders are `{ n: name, p: parent, c: color, o: order among siblings, i?: icon }` and repos are `{ "owner/name": [folderIds] }`. Change folder order only through `placeFolder()`, which renumbers the siblings. Keys are short on purpose, because sync quota is about 100 KB. Never rename an existing key or folder-icon key. Add new optional fields and handle them in `normalize()`.
5. Don't add permissions to `manifest.json` without a clear reason.
6. Every UI change must look right in both light and dark themes.

## Checking your work

- `node --check` on every changed `.js` file.
- `node scripts/build.mjs` must succeed.
- Visual check: run `python -m http.server 5173`, then open `dev/preview.html` (with `?theme=dark`) and `dev/options.html`. Check the console for errors.
- Add a line under *Unreleased* in `CHANGELOG.md`.
