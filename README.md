<div align="center">

<img src="icons/icon-128.png" width="96" alt="RepoFolders icon" />

# RepoFolders

**Nested folders for your GitHub repositories, right inside GitHub.**

Free and open source · Public and private repos · Dark mode · Chrome, Edge, Brave, Arc, Opera, Vivaldi and Firefox

[Install](#install) · [Features](#features) · [Private repos](#see-your-private-repos) · [Contributing](CONTRIBUTING.md) · [Privacy](PRIVACY.md)

</div>

<p align="center">
  <img src="docs/panel-dark.png" width="380" alt="RepoFolders panel in dark mode" />
  &nbsp;&nbsp;
  <img src="docs/panel-light.png" width="380" alt="RepoFolders panel in light mode" />
</p>

---

## Why?

GitHub has no way to sort your own repositories into folders. Once you have dozens or hundreds of repos, your profile turns into one long list. Stars lists only cover starred repos and can't be nested, and topics are just tags.

**RepoFolders** adds a side panel to github.com where you build your own folder tree and file every repo into it. It never changes anything on GitHub. Your folders are stored in your browser and synced through your browser account, so they're private to you.

## Features

- 📁 **Nested folders.** Folders inside folders, as deep as you like.
- 🎨 **Colors and icons.** Give each folder one of 8 colors and one of 28 icons (code, web, mobile, data, games, design, AI and more).
- ➕ **One-click filing.** Every repo has an **Add to folder** button, and a how-to card in the *Unfiled* tab walks you through it.
- 🖱️ **Drag and drop.** Drag a repo and your folders pop up to drop it on.
- ↕️ **Your own order.** Drag a folder above or below another to reorder it, or into the middle of a folder to nest it. You can also use **Up**, **Down** or **A–Z** in the folder menu.
- ✅ **Bulk filing.** Tick a batch of repos in the *Unfiled* tab and add them all to a folder in one go.
- 🔗 **Drag links from GitHub.** Drop any repo link from GitHub (search results, profiles, stars) straight onto a folder.
- 📌 **File the repo you're viewing.** On any repo page, the *This repository* card shows its folders and lets you add more.
- 🗂️ **One repo, many folders.** A repo can live in several folders at once.
- 🔍 **Search.** Search across folder names, repo names and descriptions.
- ↩️ **Undo.** Undo deletes, moves and removals.
- 🔒 **Public and private repos**, including organization repos. Private repos need a read-only token ([see below](#see-your-private-repos)).
- 🌗 **Light and dark mode.** Matches GitHub's theme automatically, or set it yourself from the panel header or settings.
- ☁️ **Synced.** Folders sync through your browser account (Chrome Sync, Firefox Sync and so on), and you can export or import a JSON backup.
- ⌨️ **Keyboard shortcut.** <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> opens and closes the panel.

## Install

### Chrome, Edge, Brave, Arc, Opera, Vivaldi

1. Download `repofolders-…-chrome.zip` from the [latest release](https://github.com/sajalrajhans1/repofolders/releases/latest) and unzip it. Or download this repository with **Code → Download ZIP**.
2. Open your browser's extensions page:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
   - Opera: `opera://extensions`
   - Vivaldi: `vivaldi://extensions`
   - Arc: `arc://extensions`
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the unzipped folder (the one that contains `manifest.json`).
5. Go to [github.com](https://github.com) and click the folder tab on the right edge of the page.

### Firefox (128 or newer)

1. Download `repofolders-…-firefox.zip` from the [latest release](https://github.com/sajalrajhans1/repofolders/releases/latest).
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and pick the ZIP file.
3. Open `about:addons`, click RepoFolders → **Permissions**, and allow access to `github.com` and `api.github.com`. Firefox doesn't grant these automatically.

Temporary add-ons are removed when Firefox restarts. A permanent install will be possible once RepoFolders is listed on addons.mozilla.org.

> Safari isn't supported yet. It needs a separate Xcode wrapper, and contributions are welcome.

## Using it

| To… | Do this |
| --- | --- |
| Open the panel | Click the folder tab on the right edge of GitHub, click the toolbar button, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> |
| Create a folder | Click **+** in the panel header |
| Create a subfolder | Hover a folder and click its **+** |
| Rename, recolor, change the icon or delete | Hover a folder and click **⋯** |
| File a repo | Open the *Unfiled* tab and click **＋ Add to folder** on the repo |
| File many repos at once | Tick them in *Unfiled* or *All repos*, then click **Add to folder** at the bottom |
| Drag a repo into a folder | Grab a repo card. Your folders pop up so you can drop it on one |
| File the repo you're viewing | Use **Add to folder** on the *This repository* card |
| Reorder folders | Drag a folder onto the **top or bottom edge** of another folder. A blue line shows where it will land |
| Put a folder inside another | Drag it onto the **middle** of another folder, or onto the "top level" zone to move it back out |
| Reorder without dragging | Folder **⋯** menu → **Up**, **Down**, or **A–Z** to sort that level by name |
| Remove a repo from a folder | Hover the repo and click **×**. It stays on GitHub, of course |
| Switch light or dark mode | Click the theme button (◐ / ☀ / ☾) in the panel header |

## See your private repos

Without a token, RepoFolders lists the public repos of the account you're signed in to on GitHub. To include **private and organization repos**:

1. Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new):
   - **Token name:** `RepoFolders`
   - **Repository access:** *All repositories*
   - **Permissions:** click **Add permissions**, search for **Metadata**, and tick it (it stays *Read-only*). It's the only permission RepoFolders needs.
   - ⚠️ **Don't skip the Metadata step.** GitHub gives a new token *no* permissions by default, and without Metadata it can only see public repos.
2. Click the ⚙ in the panel (or open the extension's options) and paste the token.

**Already made a token and still see no private repos?** Edit the token on [GitHub's token page](https://github.com/settings/personal-access-tokens): **Edit → Add permissions → Metadata → Update**. You don't need a new token. Then click **Check again** in RepoFolders settings. The settings page warns you when a token can't see private repos.

Fine-grained tokens cover one account or organization at a time. If you need repos from several organizations at once, a [classic token](https://github.com/settings/tokens/new?description=RepoFolders&scopes=repo) with the `repo` scope also works. Be aware that `repo` grants much more access than RepoFolders uses.

**Where does the token go?** It's stored in your browser's local extension storage and never syncs. It's only sent to `api.github.com`, and only from the extension's background worker, so GitHub pages never see it. Details are in [PRIVACY.md](PRIVACY.md).

## How it works

```
manifest.json            Extension manifest (Manifest V3)
src/
  background.js          GitHub API calls, 30-minute repo cache, toolbar button and shortcut
  shared/storage.js      Folder tree: compressed and chunked into browser sync storage
  content/content.js     The panel UI, injected into github.com inside a Shadow DOM
  content/panel.css      Panel styles (light and dark themes)
  content/icons.js       Octicons plus RepoFolders' own folder icons
  options/               Settings page: token, appearance, backup and restore
scripts/
  build.mjs              Builds dist/chrome and dist/firefox
  make_icons.py          Regenerates the extension icons
dev/                     Browser previews of the panel and settings with fake data
```

- **No build step, no framework, no dependencies.** It's plain JavaScript, HTML and CSS that you can read in one sitting.
- **Shadow DOM.** The panel can't clash with GitHub's styles, and GitHub's styles can't break it.
- **Fits in browser sync.** Browser sync allows about 100 KB per extension. RepoFolders compresses your folder tree (deflate + base64) and splits it across keys, which leaves room for thousands of filed repos. The settings page shows how much you're using.

## Development

```bash
git clone https://github.com/sajalrajhans1/repofolders.git
cd repofolders
```

**Run the real extension.** Load the folder unpacked (see [Install](#install)). After a change, click ↻ on the extension's card, then refresh GitHub.

**Work on the UI quickly.** The `dev/` pages fake the browser APIs with sample repos and folders, so you can edit and refresh without reloading the extension:

```bash
python -m http.server 5173
# Panel:    http://localhost:5173/dev/preview.html   (?theme=dark  &authed=1  &empty=1  &closed=1)
# Settings: http://localhost:5173/dev/options.html   (?welcome=1)
```

**Build for each browser:**

```bash
node scripts/build.mjs      # → dist/chrome and dist/firefox
```

**Release:** bump `version` in `manifest.json`, add notes to `CHANGELOG.md`, then push a tag such as `v1.1.0`. GitHub Actions builds both ZIPs and publishes a release.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. If you work with an AI coding agent, point it at [AGENTS.md](AGENTS.md).

## Roadmap

Ideas welcome! Open an issue or a pull request.

- [ ] Publish to the Chrome Web Store, Edge Add-ons and addons.mozilla.org
- [ ] Drag to reorder folders manually
- [ ] Show folder chips on GitHub's own repository list
- [ ] Optional sync through a private Gist, to share folders across different browsers
- [ ] Full keyboard navigation in the folder tree
- [ ] Safari support

## License

[MIT](LICENSE). The GitHub-style icons come from [Octicons](https://github.com/primer/octicons) (MIT).

RepoFolders is an independent project, not affiliated with or endorsed by GitHub.
