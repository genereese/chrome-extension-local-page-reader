# Local Page Reader

A Manifest V3 Chrome extension. Click the toolbar button (or press the keyboard shortcut) to download the current page's HTML source in your downloads folder, then open that local copy in a new tab. Works on Windows and Linux.

## Install (load unpacked)

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome (or `edge://extensions` in Edge).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose this folder.

## Usage

Open the page you want to save and click the **Local Page Reader** toolbar button, or press the **save-page** command shortcut (`Ctrl+Shift+L` by default; change it in `chrome://extensions/shortcuts`). The extension saves the page source as `paywall-temp.html` in your downloads folder (overwriting it each time) and opens the local copy in a new tab.

The extension skips non-HTML pages (e.g. images or PDFs) and shows an error notification instead. The saved file is left in place for you to delete.

## Files

- `manifest.json` - extension manifest
- `service-worker.js` - background service worker that fetches, saves, and opens the page
- `icons/icon-128.png` - toolbar and extension icon
- `make-icon.js` - Node script that regenerates the icon (`node make-icon.js icons/icon-128.png`)

## Permissions

- `activeTab` - access the current tab's URL when you click the button
- `downloads` - save the page source
- `notifications` - show an error notification if something fails
