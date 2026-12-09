# Changelog

## Unreleased

## 1.2.0

- Reorder folders by dragging: drop on the top or bottom edge of a folder to place it above or below, or on the middle to nest it. A blue line shows where it will land.
- Folder menu: **Up**, **Down**, and **A–Z** (sort that level by name). Moves can be undone.
- New folders are added at the end of their level instead of being sorted by name.

## 1.1.0

- **Fix:** the token instructions missed a step. GitHub's fine-grained tokens now start with no permissions, so they only saw public repos. The instructions now say to add the *Metadata* permission.
- Settings warns when your token can't see private repos and shows how to fix it, with a *Check again* button. The panel shows a matching warning.
- Clearer filing: every repo card has an **Add to folder** button, the *Unfiled* tab has a how-to card, and the *Folders* tab shows how many repos still need a folder.
- Dragging a repo from a list now pops up your folders to drop it on.
- Dev previews always load fresh files, and the settings preview can simulate a saved token.

## 1.0.0

- First release: nested folders, drag and drop, bulk filing, multi-folder repos, search, undo, Chrome Sync, private repos with a token, and backup export and import.
- Folder colors (8) and folder icons (28).
- Light and dark mode: matches GitHub automatically, or choose one from the panel header or settings.
- Firefox build (`node scripts/build.mjs`), alongside Chrome, Edge, Brave, Arc, Opera and Vivaldi.
