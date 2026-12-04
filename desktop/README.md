# skill-shelf desktop

The Electron main process of the skill-shelf desktop app. It keeps this machine in Sync with the Library, shows a tray icon, keeps a history of what changed and talks to GitHub for sign-in, pull requests and reviews. The interface is the Angular project in `ui/`; until it has been built, the window loads a placeholder page that says so.

## Run the tests

```
cd desktop
npm install
npm test          # node --test over test/, straight from the TypeScript source
npm run typecheck
```

Tests use fakes and temporary folders only. They never call GitHub, never start Electron and never touch your Claude Code or Codex folders. They need Node 22.18 or newer (type stripping).

## What `npm start` does

It bundles `main/main.ts` and `preload/preload.ts` with esbuild into `dist/` and then starts Electron on the result. The bundle step exists because the main process imports the CLI's `.ts` sources from `../src`. It uses your real home folder; set `SKILL_SHELF_HOME_DIR` to point it somewhere else. `npm run build` only does the bundle.

The app starts a Sync, subscribes to the Library's Relay when `shelf.yml` names one (otherwise it Syncs every 15 minutes), and stays in the tray when the window is closed. Start at login is off until you turn it on from the tray menu.

`electron . --smoke` builds the app against fakes, prints one JSON line and quits. It needs `SKILL_SHELF_HOME_DIR` set to a temporary folder.

## Layout

- `main/` the logic (no Electron) plus `main/electron/`, the only files that import `electron`.
- `preload/` the script that exposes the bridge to the page.
- `shared/` the bridge contract and the ipc channel names.
- `test/` tests and the named fakes in `test/fakes/`.
- `ui/` the interface (Angular), a package of its own.

## The interface

```
cd desktop/ui
npm install
npm start         # ng serve, in a browser, against a sample bridge
```

It is one screen, the Workbench: the Library as one tab per Tier (a Tier's Skills are fetched the first time its tab is opened), open Skills as tabbed documents, the facts of the open Skill on the right and the activity underneath. A Skill opens on a rendered preview of its `SKILL.md`: GitHub-flavoured Markdown through `marked`, fenced code coloured by `shiki`, raw HTML kept, images from a data URI or from the Skill's folder. The other views are the source, the Owners and this machine.

Signed in, the top bar shows who you are, the bottom panel lists the pull requests open on the Library with an Approve button, and for a Skill you own (or any Skill, as a Maintainer) the source view can be edited and the Owners view offers Promotion, Demotion, Retirement and Revocation. Each of those opens a pull request; nothing changes on other machines until it is merged.

In a browser there is no preload script, so `ng serve` uses `SampleDeskBridge`, which changes nothing on the machine. Inside Electron the interface only talks to `window.skillShelf`. `npm run build:ui` (from `desktop/`) writes the interface to `dist/ui/`, which the window loads when it is there.

A `SKILL.md` is other people's HTML next to a bridge that can install, propose and approve. The page's Content-Security-Policy allows no inline script and nothing from the network, the renderer removes scripts, styles, frames and forms before the markup reaches the page, and the preview is a contained box so a document cannot draw over the app.

## What has run for real

The app has been started in Electron on a scratch home folder with a local git folder as the Library (`SKILL_SHELF_LIBRARY=<path>`; with a folder there is no GitHub, so no sign-in and no pull requests). There it read the catalogue, installed a Skill, delivered the Mandatory Set to Claude Code and Codex, showed a picture named relative to a `SKILL.md`, did not run that file's script or `onerror` handler, and followed a Library Event from a Relay on localhost: the Sync ran, the new Revision of a mandatory Skill reached both Tools, the Activity panel showed it and the open document changed, all without a click.

## Which Library

A fresh install follows `https://github.com/gcamara/skill-shelf.git`. **Settings** in the top bar takes another GitHub repository URL or a folder on the machine, saves it in `~/.skill-shelf/desktop-settings.json` and restarts the app on it. The `SKILL_SHELF_LIBRARY` variable wins over both and locks the field, which is what tests use.

The app starts `git` to fetch a Library. When git is not on the machine, a bar under the top bar says so and links to the download page.

## Give it to someone

```
npm run package:win   # release/SkillShelf-<version>-windows-portable.exe, one file, no install
npm run package:mac   # on a Mac: release/SkillShelf-<version>-mac-<arch>.zip
```

Neither build is signed with a paid certificate. On Windows, SmartScreen shows "Windows protected your PC": More info, then Run anyway. On macOS the first open is refused; allow it under System Settings, Privacy & Security, Open Anyway, or run `xattr -cr "/Applications/Skill Shelf.app"` once.

What the other machine needs: git, and the `claude` or `codex` command if the Skills are to land anywhere. The first Sync adds the Mandatory Set plugin to each of those Tools without asking; that is what the app is for, so say it to whoever you hand it to. Nothing else; there is no account to create to browse, install and sync a public Library.

## Not built

- Sign-in, proposing and approving have run against the sample bridge only. No Library declares a GitHub client id yet, so inside Electron the Sign in button has never appeared.
- An installer, code signing and an app icon (the builds carry Electron's).
- Auto-update.
- The GitHub adapter has only been exercised against fakes, never against the real API.
