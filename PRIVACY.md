# Privacy

RepoFolders collects nothing. It has no servers, no analytics and no tracking.

**What it stores, and where:**

| Data | Where | Synced? |
| --- | --- | --- |
| Your folders and which repos are in them | `chrome.storage.sync` | Yes, through your browser account's own sync (for example Chrome Sync) |
| Your GitHub access token, if you add one | `chrome.storage.local` | No, it stays on this computer |
| A cached list of your repositories (name, description, language, stars, visibility, last push) | `chrome.storage.local` | No |
| Panel preferences (open or closed, expanded folders) | `chrome.storage.local` | No |

**Network requests:** the extension only talks to `api.github.com`, to list your repositories and to check that a token works. Requests are made from the extension's background worker, so GitHub's web pages never see your token.

**Permissions:**

- `storage`: save your folders and settings.
- Access to `github.com`: show the folder panel there.
- Access to `api.github.com`: load your repository list.

To remove everything, use **Delete all folders** and **Remove token** in settings, or uninstall the extension.
