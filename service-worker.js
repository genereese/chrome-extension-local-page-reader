// Local Page Reader (MV3)
// Click the toolbar button (or trigger the "save-page" command) -> the
// current page's raw HTML source is read, saved as a single paywall-temp.html
// in the user's downloads directory (overwritten each time), and the local
// copy is opened in a new tab. The file is left in place for the user to
// deal with.
//
// OS-agnostic: no hardcoded paths or home directories. Local files are
// opened via file:// URLs built from the downloaded file's absolute path.

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Convert an absolute OS path (POSIX or Windows) into a valid file:// URL.
function toFileUrl(path) {
  let p = String(path).replace(/\\/g, '/');
  if (/^[A-Za-z]:\//.test(p)) p = '/' + p; // C:/... -> /C:/...
  const parts = p.split('/').map((s, i) => (i === 1 && /^[A-Za-z]:$/.test(s)) ? s : encodeURIComponent(s));
  return 'file://' + parts.join('/');
}

function injectBase(html, sourceUrl) {
  if (/<base\s/i.test(html)) return html; // source already declares a base — don't add a second
  const baseTag = '<base href="' + escapeHtml(sourceUrl) + '">';
  if (/(<head[^>]*>)/i.test(html)) return html.replace(/(<head[^>]*>)/i, (m) => m + baseTag);
  if (/(<html[^>]*>)/i.test(html)) return html.replace(/(<html[^>]*>)/i, (m) => m + baseTag);
  return baseTag + html;
}

async function waitForDownload(id) {
  for (let i = 0; i < 150; i++) {
    const items = await chrome.downloads.search({ id });
    const item = items && items[0];
    if (item && item.state === 'complete' && (item.filePath || item.filename)) return item;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

function reportError(err) {
  console.error('Local Page Reader:', err);
  chrome.action.setBadgeText({ text: '!' }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ color: '#d32f2f' }).catch(() => {});
  try {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: 'Local Page Reader',
      message: String((err && err.message) || err),
    }).catch(() => {});
  } catch (e) { /* notifications unavailable */ }
  // Clear the error badge after a few seconds so it doesn't stick forever.
  setTimeout(() => {
    chrome.action.setBadgeText({ text: '' }).catch(() => {});
  }, 4000);
}

let running = false;

// Runs in the service worker, not the page: fetch the raw source as served.
async function downloadAndOpen(tab) {
  if (running) return; // ignore re-entrant clicks/commands while a save is in flight
  running = true;
  try {
    if (!tab || tab.id == null) throw new Error('No active tab.');

    await chrome.action.setBadgeBackgroundColor({ color: '#1e3a8a' });
    await chrome.action.setBadgeText({ text: '…' });

    const sourceUrl = tab.url;
    const resp = await fetch(sourceUrl, { credentials: 'include' });
    if (!resp.ok) throw new Error('Could not fetch the page (HTTP ' + resp.status + ').');

    const contentType = resp.headers.get('content-type') || '';
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      throw new Error('This page is not HTML (' + (contentType.split(';')[0].trim() || 'unknown content type') + ') — nothing to save.');
    }

    const html = await resp.text();
    if (!html.trim()) throw new Error('The page returned no source.');

    // Keep relative links working from the local copy.
    const finalHtml = injectBase(html, sourceUrl);

    const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(finalHtml);
    const downloadId = await chrome.downloads.download({
      url: dataUrl,
      // Relative to the user's download directory (e.g. Desktop).
      filename: 'paywall-temp.html',
      conflictAction: 'overwrite',
    });

    const item = await waitForDownload(downloadId);
    if (!item) throw new Error('Download did not finish in time.');
    const fullPath = item.filePath || item.filename;
    if (!fullPath) throw new Error('Download finished but no file path was reported.');

    await chrome.tabs.create({ url: toFileUrl(fullPath) });
    await chrome.action.setBadgeText({ text: '' });
  } catch (err) {
    reportError(err);
  } finally {
    running = false;
  }
}

chrome.action.onClicked.addListener((tab) => {
  if (!tab || tab.id == null) return;
  downloadAndOpen(tab);
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== 'save-page') return;
  chrome.tabs.query({ active: true, currentWindow: true })
    .then(([tab]) => { if (tab) downloadAndOpen(tab); })
    .catch((err) => reportError(err));
});
