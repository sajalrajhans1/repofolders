# Contributing to RepoFolders

Thanks for helping! Bug reports, ideas and pull requests are all welcome.

## Ground rules

- **Keep it dependency-free.** RepoFolders is plain JavaScript, HTML and CSS with no build step. Anyone should be able to read the whole codebase and load it unpacked.
- **Privacy first.** Never send data anywhere except `api.github.com`. Never expose the token to page scripts. Don't add analytics or tracking.
- **Minimal permissions.** A new permission in `manifest.json` needs a clear reason in the PR description.
- **Don't break saved folders.** If you change the stored data shape in `src/shared/storage.js`, bump `SCHEMA_VERSION` and migrate old data in `normalize()`.

## Getting set up

1. Fork and clone the repo.
2. Load it unpacked from `chrome://extensions` with Developer mode on.
3. For quick UI work, run `python -m http.server 5173` and open `http://localhost:5173/dev/preview.html` (panel) or `dev/options.html` (settings). Both fake the extension APIs with sample data.
4. To try Firefox, run `node scripts/build.mjs` and load `dist/firefox/manifest.json` from `about:debugging`.

## Before you open a pull request

- Test in the real extension on github.com, in both **light and dark** themes.
- If you touched browser APIs, also test the Firefox build, and use the `ext` alias rather than `chrome.*`.
- Run `node --check` on changed JavaScript files and `node scripts/build.mjs`.
- Test with a **fresh profile** (no folders) and with lots of folders and repos.
- Check the browser console for errors, both on the page and on the service worker (*Inspect views* on the extension card).
- Keep PRs focused: one feature or fix per PR.
- Add a line to `CHANGELOG.md` under *Unreleased*.

## Code style

- Two-space indentation, single quotes, semicolons.
- Escape every piece of user or API text with `esc()` before it goes into HTML.
- UI colors come from the CSS variables at the top of `panel.css`, so both themes stay in step.

## Reporting bugs

Open an issue with your browser and version, what you did, what you expected and what happened. Include any console errors. Please don't paste your token anywhere.
