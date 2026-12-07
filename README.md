# EZ Tab Renamer

Manifest V3 Chrome extension that overrides and locks browser tab titles by URL without title flicker.

Download the latest installable ZIP from [GitHub Releases](https://github.com/Evgenii-Zinner/ez-tab-renamer/releases). Each `v*` tag runs the project checks and attaches a ZIP to its release.

## Mechanism

Standard tab-renaming extensions react after a page mutates its title (`chrome.tabs.onUpdated` or an isolated `MutationObserver`), causing visible flickering. EZ Tab Renamer eliminates the delay by separating storage/matching from DOM interception:

1. **Dynamic script registration (`background.js`)**: Registers two content scripts at `runAt: "document_start"` only for origins granted by the user.
2. **Synchronous interception (`main-lock.js`, `world: "MAIN"`)**: Runs before page scripts execute and intercepts:
   - `document.title`
   - `HTMLTitleElement.prototype.text`
   - `Node.prototype.textContent` (scoped to `HTMLTitleElement`)
   - `CharacterData.prototype.data` and `Node.prototype.nodeValue` (scoped to text nodes inside `<title>`)
   - Direct `<head>`/`<title>` DOM mutations via `MutationObserver`
   - SPA navigation via `history.pushState` / `history.replaceState` wrappers
3. **Storage bridge (`bridge.js`, `world: "ISOLATED"`)**: Reads rules from `chrome.storage.local`, matches `location.href` via `matcher.js`, and dispatches the resolved title string to `main-lock.js` via `CustomEvent` on initial load, `popstate`, `hashchange`, SPA navigation, and `chrome.storage.onChanged`.

### State & Restore Behavior

- **`pending`**: On initial load, `main-lock.js` holds title writes and temporarily suppresses `<title>` text with `\u200B` until `bridge.js` responds (falls back to `unlocked` after `500ms` if the bridge does not reply).
- **`locked`**: Setters silently store the site's intended title in `lastPageTitle` (avoiding `TypeError` in `"use strict"` mode) while returning the configured title.
- **`unlocked`**: Restores `lastPageTitle` (or falls back to `<title>` text) immediately when a rule is paused, deleted, or navigated away from in an SPA.

## Pattern Matching

Pattern evaluation and Chrome permission generation share a single parser in `matcher.js` (`EZTabMatcher`):

| Pattern                      | Matches                                | Chrome Origin Requested                    |
| :--------------------------- | :------------------------------------- | :----------------------------------------- |
| `discord.com`                | Apex domain + subdomains, HTTP & HTTPS | `*://discord.com/*`, `*://*.discord.com/*` |
| `*.atlassian.net`            | Apex + all subdomains, HTTP & HTTPS    | `*://*.atlassian.net/*`                    |
| `localhost:3000`             | Exact host + port                      | `*://localhost/*`                          |
| `127.0.0.1`                  | Exact IPv4 host (no `*.` expansion)    | `*://127.0.0.1/*`                          |
| `https://app.com/chat/*`     | Scheme + path glob                     | `https://app.com/*`                        |
| `*`, `*://*/*`, `<all_urls>` | All HTTP/HTTPS URLs                    | `*://*/*`                                  |

- **Precedence**: When multiple active rules match the same URL, the longest pattern string wins.
- **Restrictions**: Non-HTTP(S) schemes (`chrome://`, `edge://`, `about:`, `file://`) and partial host wildcards (e.g., `foo*bar.com`) are rejected by validation.

## Permissions

Declared in `manifest.json`:

- `storage`: Persists `rules` and transient `pendingRule` state in `chrome.storage.local`.
- `scripting`: Registers dynamic `MAIN`/`ISOLATED` scripts and injects into matching already-open tabs (`injectImmediately: true`) when rules change.
- `activeTab`: Reads the current tab URL only when the popup opens to populate `Domain` / `Path` / `Full URL` quick-fill buttons.
- `optional_host_permissions` (`*://*/*`): Requests host access per domain via `chrome.permissions.request()` only when adding, editing, or enabling a rule.

### Popup Permission Handoff

Opening Chrome's native permission dialog closes the extension popup, canceling any `await` continuations in `popup.js`. To prevent rule loss:

1. `popup.js` writes `pendingRule` (`{ rule, origins }`) to `chrome.storage.local` without `await`ing before calling `chrome.permissions.request()`, preserving the user gesture.
2. If the permission was already granted, `popup.js` commits the rule directly in the callback.
3. If the prompt closed the popup and the user clicked **Allow**, `background.js` handles `chrome.permissions.onAdded`, promotes `pendingRule` into `rules`, clears `pendingRule`, and syncs open tabs.
4. Any leftover ungranted `pendingRule` from a dismissed/denied prompt is cleaned up on the next popup `init()`.

## Local Installation

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the directory containing `manifest.json`.

## Project Structure

```text
ez-tab-renamer/
├── manifest.json              # Extension manifest (MV3)
├── matcher.js                 # Shared URL pattern parser, matcher, and origin converter
├── background.js              # Dynamic script registration, tab injection, permission sync
├── bridge.js                  # ISOLATED-world storage reader and URL change listener
├── main-lock.js               # MAIN-world synchronous title interceptor
├── popup.html                 # Extension popup markup
├── popup.css                  # Extension popup styles
├── popup.js                   # Popup state, form validation, permission request flow
├── icons/                     # Extension PNG icons (16, 48, 128)
├── stores/                    # Chrome Web Store promotional assets and submission kit
├── worker.js                  # Cloudflare Worker serving /, /privacy, and /support
└── LICENSE                    # MIT License
```
