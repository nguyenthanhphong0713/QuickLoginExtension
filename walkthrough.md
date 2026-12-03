# Project Walkthrough & Context

## Current Active Focus
- **Branch:** `main`
- **Working Tree:** Clean
- **Current Version:** `v1.7.0` (`manifest.json`, `popup.html`)
- **Active State:** Released `v1.7.0` with 3-mode view switcher (`Standard`, `Compact` 1-col, `Grid` 3-col), lightweight Floating Bubble mode, and Antigravity context/skill docs (`AGENTS.md`, `walkthrough.md`).

## Recent Milestones & Decisions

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
