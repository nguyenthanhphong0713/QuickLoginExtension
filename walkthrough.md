# Project Walkthrough & Context

## Current Active Focus
- **Branch:** `main`
- **Working Tree:** Clean
- **Current Version:** `v1.9.0` (`manifest.json`, `popup.html`)
- **Active State:** Released `v1.9.0` with PixiJS-redesigned Lumi squircle bubble icon (`images/bubble-icon.png`), `update.bat` + Native Messaging Host updater, GitHub Release tag semver check + `#updateBanner`, and dedicated `#settingsModalOverlay`.

## Recent Milestones & Decisions

### [2026-12-10] v1.9.0 — PixiJS Bubble Icon, Dedicated Settings Modal & GitHub Release Updater
- Rendered a new Lumi crimson-ruby squircle emblem (`images/bubble-icon.png`) using PixiJS v8 and updated `content-bubble.js` to replace the Messenger-like blue circle.
- Added `update.bat` (supports `git pull` or GitHub Release ZIP overwrite while preserving `config.json`) plus optional Native Messaging Host scripts (`updater-host.ps1`, `updater-host.bat`, `install-updater.bat`).
- Added `nativeMessaging` permission in `manifest.json`, GitHub Releases `/releases/latest` semver tag check (`parseSemver`/`compareSemver`, 6h cache), `#updateBanner`, and `Check Update` button in `popup.html` / `popup.js`.

### [2026-12-04] Project Links Manager (`popup.html` / `popup.js` / `content.js`)
- Added a 2-tab switcher (`Tài khoản` / `Dự án`) and a bottom-sheet Project Edit Modal (`#projectModalOverlay`) in `popup.html` for editing project title, URL, environment (`Dev`/`Staging`/`Prod`), default account, and `autoSubmit` mode (auto-login vs. fill-only).
- Updated `popup.js` and `content.js` to support `autoSubmit: false` (fill username & password without auto-clicking submit), auto-record visited projects trimmed to base project URL (`origin/projectSegment`, e.g. `.../LUNEDEV`) via `extractProjectInfo`, smart-jump to existing open tabs, and export/import `projects` in `config.json` v2.

### [2026-12-04] v1.8.0 — Integrated Text Utility (`text_utility.html` / `text_utility.js`)
- Ported all 11 conversion modes from `D:\TextUtility` (`SPLIT`, `JOIN`, `DEDUP`, `SORT_ASC`, `SORT_DESC`, `RM_EMPTY`, `SQL_IN`, `CLEAN_DB`, `REGEX`, `SQL_REPLACE_BEAUTIFY`, `SQL_REPLACE_UNBEAUTIFY`) into a 2-pane UI synced with `ql_theme`.
- Added expandable multi-line `Wrap string` (`%s` template), Find & Replace bar (`Ctrl + H` / `Ctrl + F`), and VSCode-style multi-cursor/column selection (`Ctrl + Shift + ↑↓←→` / `Shift + Alt + ↑↓←→`, `Alt + ↑↓` move lines, `Tab`/`Shift+Tab` indent).
- Added `Text Utility` button to `popup.html` 4-column toolbar, `🔧 Text Utility` context menu in `background.js`, and `Alt + T` (`open_text_utility`) command in `manifest.json`.

### [2026-12-03] v1.7.0 — 3-Mode View Switcher & Lightweight Floating Bubble
- Added a segmented view-mode switcher (`#viewModeSwitch`) in `popup.html` footer (unified across both main popup and Floating Bubble) with CSS layouts for `standard` (`392px`), `view-compact` (dense 1-row tiles, hover-only edit/delete actions), and `view-grid` (`720px`, 3-column CSS Grid).
- Added `body.is-bubble-mode` in `popup.html` / `popup.js` so the Floating Bubble hides `.header`, `.session-status-bar`, and `.toolbar`, and defaults to `compact` 1-col (`392x440`).
- Updated `popup.js` to persist toolbar (`ql_view_mode`, default `standard`) and Floating Bubble (`ql_bubble_view_mode`, default `compact`) preferences separately, posting `RESIZE_QL_BUBBLE` to `window.parent` when embedded.
- Updated `content-bubble.js` to handle `RESIZE_QL_BUBBLE` messages and dynamically clamp popover dimensions to the viewport.

### [2026-12-01] v1.6.0 — Floating Login Bubble & 1-Click Tile Login (`ac1c8be`)
- Added `content-bubble.js` to detect visible `input[type="password"]` and paired username/email inputs (with `MutationObserver` for dynamic SPA/ERP forms), adjust `padding-right` (`>= 40px`), and track coordinates on `scroll` (capture phase), `resize`, and `ResizeObserver`.
- Isolated the `28x28px` floating bubble and `392x540px` iframe popover inside `attachShadow({ mode: 'closed' })` (`z-index: 2147483647`), pointing the iframe to `popup.html` via `web_accessible_resources` in `manifest.json`.
- Updated `popup.js` so clicking anywhere on an account tile (excluding Edit/Delete buttons) immediately triggers `handleSmartLogin(acc)` and posts `CLOSE_QL_BUBBLE` to `window.parent` when embedded in the iframe.
- Bumped extension version to `1.6.0` in `manifest.json` and `popup.html`.

### v1.5.0 — Expired-Session Direct Fill & Icon Redesign (`b957756`, `a53d5fd`)
- Fixed `handleSmartLogin` in `popup.js` to fill password and submit directly on expired sessions without refreshing the page URL.
- Redesigned extension icons and fixed popup layout overlap issues.

### Core Platform & Tooling Foundations (`8c8df1d`, `3d1deda`, `dc973e0`, `fae5dd2`)
- Redesigned `popup.html` / `popup.js` UI with Dark/Light mode, real-time search, and race-condition fixes on login actions.
- Integrated **Arito Icon Picker** (`icon_picker.html`, `icon_picker.js`, `ChooseIcon.html`) with `Alt + 1/2/3` shortcuts, zoom, and CSS/coordinate clipboard copy.
- Established Shadow DOM comment template modal (`content.js`), `Alt + R` `ClearCacheServer` (`background.js`), AES-256 password encryption (`crypto-js.min.js`), and Arito Portal `SwitchUser`.
