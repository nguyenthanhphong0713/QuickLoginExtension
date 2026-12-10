# AGENTS.md — Lumi QuickLogin ERP

## 1. Project Overview & Tech Stack

**Lumi QuickLogin ERP** (v1.9.0) is a Chrome/Edge Browser Extension built on **Manifest V3** using **Vanilla JavaScript (ES6+)**, **HTML5/CSS3**, and **CryptoJS (AES-256)** with **no external runtime bundler**.

### Core Capabilities
- **Multi-Account Switching & Auto-Fill**: Manages accounts across environments (`Dev`, `Staging`, `Prod`) in `chrome.storage.local` and auto-fills login forms on standard and SPA pages (React, Angular, Vue) via Native Value Setter.
- **1-Click Re-login**: Automatically triggers system logout (`$.invoke('Logout')`), stores a 2-minute expiring `autoLogin` flag in `chrome.storage.local`, and completes login on redirect via `content.js`.
- **Floating Login Bubble**: Detects visible password/username inputs on static and SPA/ERP pages (`MutationObserver`), injects a Shadow DOM (`mode: 'closed'`) bubble button, and opens `popup.html` inside a viewport-aware iframe popover (`content-bubble.js`).
- **AES-256 Password Encryption**: Encrypts all stored passwords with CryptoJS AES-256 before persisting to `chrome.storage.local` or exporting to `config.json`.
- **Background Cache Clearing (`Alt + R`)**: Executes `ClearCacheServer` (`$.clearClientCache()`, `$.invoke('ClearCacheServer')`) in `MAIN` world and reloads the active tab.
- **Shadow DOM Comment Templates**: Context menu (`Add comment` -> `Danh mục`, `Chứng từ`, `Report`) opens a Shadow DOM modal with dynamic `[$placeholder]` inputs and injects text via `document.execCommand('insertText')` with prototype/Range fallbacks.
- **Arito Portal User Switcher**: 1-click toggle between base user and support user on `id.arito.net` (`sysappregistersupport` / `SwitchUser`).
- **Arito Icon Picker (`Alt + I`, `Alt + 1/2/3`)**: Interactive CSS sprite coordinate & CSS snippet picker (`-X, -Y`) with zoom, custom sprite upload, and history.
- **Text Utility (`Alt + T`)**: 2-pane string & SQL utility (`text_utility.html` / `text_utility.js`) supporting 11 modes (`SPLIT`, `JOIN`, `DEDUP`, `SORT_ASC`, `SORT_DESC`, `RM_EMPTY`, `SQL_IN`, `CLEAN_DB`, `REGEX`, `SQL_REPLACE_BEAUTIFY`, `SQL_REPLACE_UNBEAUTIFY`) with real-time preview, presets, wrap templates, and Dark/Light theme.
- **Configuration Import/Export**: Imports/exports account lists via `config.json`.

---

## 2. File Map & Responsibilities

| Path | Responsibility |
| :--- | :--- |
| `manifest.json` | MV3 manifest: permissions (`storage`, `activeTab`, `scripting`, `contextMenus`, `tabs`), `<all_urls>` host permissions, keyboard shortcuts (`Alt+R`, `Alt+I`), `content_scripts`, and `web_accessible_resources`. |
| `background.js` | Service Worker: handles `clear_cache` and `open_icon_picker` commands/messages, builds hierarchical `contextMenus`, and dispatches `OPEN_COMMENT_TEMPLATE_MODAL` to active tabs. |
| `content.js` | Content script: runs 2-minute `autoLogin` flow on page load, renders Shadow DOM modal for dynamic comment templates, and injects formatted text into inputs/editors. |
| `content-bubble.js` | Content script: detects visible login forms via `MutationObserver`, adjusts input `padding-right`, tracks coordinates on `scroll`/`resize`, and mounts a closed Shadow DOM floating bubble + `popup.html` iframe popover. |
| `popup.html` | Main extension popup UI (also loaded inside the floating bubble iframe): account list, search (`Ctrl/Cmd + K`), Dark/Light theme, Add/Edit account modal, Switch User, Clear Cache, and Icon Picker triggers. |
| `popup.js` | Popup logic: account CRUD, AES-256 encryption/decryption, 1-click tile login (`handleSmartLogin`), `checkLoginStatus`/`fillAndLogin`/`triggerLogout`/`triggerSwitchUser` injected scripts, `config.json` export/reset, and `CLOSE_QL_BUBBLE` iframe messaging. |
| `icon_picker.html` | UI for the Arito Icon Picker tool (by PhuocTL, integrated by Lumi QuickLogin ERP Team). |
| `icon_picker.js` | Icon Picker logic: sprite sheet rendering, `Alt + 1/2/3` tab switching, zoom slider, coordinate calculation, clipboard copy (`Ctrl + C`), and recent icon history. |
| `text_utility.html` | UI for the integrated Text Utility tool (2-pane editor, mode controls, presets, Dark/Light theme). |
| `text_utility.js` | Text Utility engine: 11 string/SQL conversion modes including AST-based `SQL REPLACE / CASE` Beautify & Unbeautify. |
| `ChooseIcon.html` | Backward-compatibility redirect page forwarding to `icon_picker.html`. |
| `config.json` | Default seed account list (with AES-encrypted passwords). |
| `crypto-js.min.js` / `crypto-js.js` | CryptoJS AES-256 library loaded by `popup.html`. |
| `icon.png`, `icon16.png`, `icon48.png`, `icon128.png` | Extension toolbar and manifest icons. |
| `images/` | Sprite sheets (`all_icon_1.png`, `icon_menu1.png`, `custom.png`) and UI icons (`images/ui/*`). |
| `README.md` | User-facing documentation and installation/usage guide (Vietnamese). |
| `walkthrough.md` | Living session context: active branch focus, recent milestones, and architectural decisions. |
| `.agents/skills/` | Workspace Antigravity skills (`pixijs/`, `update-context/`). |

---

## 3. Coding Standards (Strictly Enforced)

### Naming Conventions
- **`camelCase`**: variables, parameters, object properties, and functions (`targetInput`, `handleSmartLogin`).
- **`PascalCase`**: classes and constructors.
- **`UPPER_SNAKE_CASE`**: module-level constants (`BUBBLE_SIZE`, `ENCRYPTION_SECRET`, `POPUP_URL`).
- **Prohibited**: **NEVER** prefix any variable, parameter, or internal function name with an underscore `_` (e.g., `_value`, `_token`, `_element` are strictly forbidden). Always use full, descriptive names and avoid obscure abbreviations.

### DOM & UI Isolation
- Any UI injected into target web pages (floating bubble, popover, modal, tooltip) **MUST** be encapsulated inside a **Shadow DOM** (`attachShadow({ mode: 'closed' })` or `'open'` where appropriate) so host page CSS cannot leak or break layout.
- Content scripts injected with `"all_frames": true` (such as `content-bubble.js`) **MUST** guard against executing inside `chrome-extension:` pages.
- When setting values on `<input>` or `<textarea>` elements in SPA frameworks (React, Angular, Vue), **MUST** use the native `Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set` setter and dispatch both `input` and `change` events with `{ bubbles: true }`.

### Security
- **NEVER** store, persist, or `console.log` plaintext passwords, secrets, or session tokens.
- All passwords **MUST** be encrypted with CryptoJS AES-256 before writing to `chrome.storage.local` or exporting to `config.json`.
- Validate structure and required fields (schema check) before importing or applying external `config.json` data.

---

## 4. Agent Session Workflow

1. **Before editing shared files** (`manifest.json`, `background.js`, `content.js`, `content-bubble.js`, `popup.js`, `popup.html`), read `walkthrough.md` to align with the current branch state and recent decisions.
2. **After completing a task**, update `walkthrough.md` (follow `.agents/skills/update-context/SKILL.md`) so the next session has accurate context.
