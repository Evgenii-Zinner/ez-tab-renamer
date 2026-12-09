# EZ Tab Renamer

Give your tabs names that make sense to you, and keep them from changing while you work.

EZ Tab Renamer lets you set a tab name for a website or a specific URL. The name stays in place even when the site tries to change it, so there's no flicker.

## Install

Install [EZ Tab Renamer from the Chrome Web Store](https://chrome.google.com/webstore/detail/jmbppfodndghpmkeffgoljcngibpodkd). The same Manifest V3 package is compatible with Microsoft Edge and can be tested locally while its Edge Add-ons listing is being prepared.

## Rename a tab

1. Open the website you want to rename.
2. Click the EZ Tab Renamer icon in your browser.
3. Enter a website or URL pattern, then enter the tab name you want.
4. Click **Add Rule** and allow the browser to access that website when prompted.

The **Domain**, **Path**, and **Full URL** buttons can fill in the pattern from your current tab. You can manage saved rules from the same popup.

### Examples

| Pattern                              | Applies to                          |
| ------------------------------------ | ----------------------------------- |
| `example.com`                        | The site and its subdomains         |
| `https://app.example.com/projects/*` | Pages in that part of the site      |
| `*`                                  | All regular HTTP and HTTPS websites |

## Privacy

Your rules are saved on your device. The extension asks for access to a website when you add a rule for it; it does not need access to every site up front. EZ Tab Renamer does not use telemetry or load remote code.

## Microsoft Edge

EZ Tab Renamer uses Manifest V3 and browser extension APIs supported by Microsoft Edge. The manifest has no `update_url`, so the same extension package can be submitted to both stores.

To test it in Edge before its Edge Add-ons listing is published, download a ZIP from [GitHub Releases](https://github.com/Evgenii-Zinner/ez-tab-renamer/releases), unzip it, open `edge://extensions`, turn on **Developer mode**, and click **Load unpacked**. Select the unzipped extension folder.

To publish, submit the release ZIP through the [Microsoft Edge Add-ons developer dashboard](https://partner.microsoft.com/dashboard/microsoftedge/overview). The listing copy and store artwork are in `stores/submission-kit.html`.

## Project files

```text
.
├── .github/workflows/release.yml  # GitHub Actions release workflow
├── icons/                         # Extension icons
├── stores/                        # Store images and submission kit
├── tests/                         # Automated tests
├── background.js                  # Coordinates rules and open tabs
├── bridge.js                      # Connects saved rules to the current page
├── main-lock.js                   # Keeps the chosen tab name in place
├── matcher.js                     # Checks whether a URL matches a rule
├── popup.css                      # Popup styles
├── popup.html                     # Popup layout
├── popup.js                       # Popup behavior
├── manifest.json                  # Manifest V3 extension settings
├── worker.js                      # Companion website pages
├── package.json                   # Development scripts and tools
├── bun.lock                       # Locked development dependencies
├── biome.json                     # Code style settings
├── .gitignore
├── LICENSE
└── README.md
```

## For contributors

To install a ZIP manually in Chrome, open `chrome://extensions`; in Edge, open `edge://extensions`. In either browser, turn on **Developer mode** and click **Load unpacked** to select the unzipped extension folder.

To run the checks, install [Bun](https://bun.sh/) and run:

```sh
bun install
bun run ci
```

`bun run ci` checks code style and runs the tests.
