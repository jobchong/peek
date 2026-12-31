import type { LocalCommand } from '../shared/types';
import { sitePattern } from '../shared/utils';

export async function activate(tab: chrome.tabs.Tab, command: LocalCommand) {
  if (!tab.id || !sitePattern(tab.url)) throw new Error('Open a regular web page to use Peek.');
  const tabId = tab.id;
  try {
    const ready = await chrome.tabs.sendMessage(tabId, command, { frameId: 0 }).catch(() => false);
    if (!ready) {
      await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: ['content.js'] });
      await chrome.tabs.sendMessage(tabId, command, { frameId: 0 });
    }
  } catch {
    throw new Error('Chrome restricts this page. Try another website or reload the tab.');
  }
}
