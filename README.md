<div align="center">
  <img src="icons/icon-128.png" width="88" alt="RepoFolders icon" />
  <h1>RepoFolders</h1>
  <p><strong>Nested folders for your GitHub repositories, right inside GitHub.</strong></p>
  <p>Public and private repos · Drag and drop · Synced across your computers · Free and open source</p>
</div>

<p align="center">
  <img src="docs/panel-dark.png" width="380" alt="RepoFolders panel in dark mode" />
  &nbsp;
  <img src="docs/panel-light.png" width="380" alt="RepoFolders panel in light mode" />
</p>

---

GitHub has no way to group your own repositories into folders. Once you have dozens or hundreds of repos, finding things gets painful. RepoFolders adds a side panel to github.com where you can:

- **Create folders and subfolders**, nested as deep as you like, each with its own color.
- **Drag and drop** repos into folders, and folders into other folders.
- **File many repos at once**: tick them in the *Unfiled* tab and add them all to a folder.
- **Put a repo in more than one folder** when it belongs in several places.
- **Drag repo links straight from GitHub** (search results, profiles, stars) onto a folder.
- **File the repo you're looking at** from the *This repository* card.
- **Search** across folder names, repo names and descriptions.
- **Undo** deletes, moves and removals.
- Use it with **public and private repos**, including organization repos.
- Keep your folders **synced** through your browser account (Chrome Sync), so they follow you to every computer.
- Get **light and dark themes** that follow GitHub's.

RepoFolders never changes anything on GitHub. Folders live in your browser, so they're private to you.

## Install

### From source (works today)

1. Download this repository: **Code → Download ZIP**, then unzip it. Or clone it with `git clone`.
2. Open `chrome://extensions` (in Edge, `edge://extensions`; in Brave, `brave://extensions`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and choose the folder that contains `manifest.json`.
5. Open [github.com](https://github.com). Click the folder tab on the right edge of the page, click the toolbar button, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>.

It works in any Chromium browser: Chrome, Edge, Brave, Arc, Opera and Vivaldi.

### Seeing your private repos

Without a token, RepoFolders lists the public repos of the account you're signed in to on GitHub. To include private and organization repos:

1. Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new):
   - **Repository access:** All repositories
   - **Permissions:** leave them alone. *Metadata: read-only* is added automatically, and it's all RepoFolders needs.
2. Open RepoFolders settings (the gear in the panel) and paste the token.

Fine-grained tokens cover one account or organization at a time. If you need repos from several organizations, a classic token with the `repo` scope works too. Be aware that GitHub's `repo` scope grants much more access than RepoFolders uses.

**Where does the token go?** It's stored in `chrome.storage.local` on your computer only, so it never syncs. It's only ever sent to `api.github.com`, and only from the extension's background worker. GitHub pages never see it. See [PRIVACY.md](PRIVACY.md).

## How it works

| Piece | File | What it does |
| --- | --- | --- |
| Panel | `src/content/content.js`, `panel.css` | Injected into github.com inside a Shadow DOM, so it can't clash with GitHub's styles. |
| Storage | `src/shared/storage.js` | Folder tree in `chrome.storage.sync`, compressed (deflate + base64) and split into chunks to fit Chrome's sync limits. |
| Background | `src/background.js` | Calls the GitHub API, caches the repo list for 30 minutes, and handles the toolbar button and shortcut. |
| Settings | `src/options/` | Token, panel preferences, backup export and import. |

Chrome Sync gives each extension 100 KB. After compression that holds thousands of filed repos. If you ever get close, the settings page shows how much you're using, and **Export backup** saves everything to a JSON file.

There's no build step, framework or dependency. It's plain JavaScript, HTML and CSS.

## Development

```bash
git clone <this repo>
cd repofolders
```

- **Try the real extension:** load the folder unpacked (see Install). After editing, click the reload icon on the extension's card in `chrome://extensions`, then refresh GitHub.
- **Iterate on the UI fast:** serve the folder and open the dev preview, which fakes the `chrome.*` APIs with sample data:

  ```bash
  python -m http.server 5173
  # open http://localhost:5173/dev/preview.html
  # options: ?theme=dark  &authed=1  &empty=1  &closed=1
  ```

- **Icons:** `python scripts/make_icons.py` (needs Pillow) regenerates `icons/`.

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Roadmap ideas

Contributions welcome! Some ideas:

- [ ] Firefox support (Manifest V3 with `browser_specific_settings`)
- [ ] Drag to reorder folders manually
- [ ] Show folder chips on GitHub's own repository list
- [ ] Optional sync through a private Gist, for syncing across different browsers
- [ ] Keyboard navigation in the folder tree
- [ ] Folder-level notes or emoji icons

## License

[MIT](LICENSE). Icons in the panel come from GitHub's [Octicons](https://github.com/primer/octicons) (MIT).

RepoFolders is an independent project, not affiliated with or endorsed by GitHub.
