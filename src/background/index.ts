import { capture } from './crop';
import { library, preferences, syncSites, updateLibrary } from './storage';
import { activate } from './activate';
import { topicFacts, topics } from './wiki';
import { liveModel, liveWatch, searchWatches } from '../market';
import { inspectWithStudio } from '../shared/vision';
import { sanitizeItem } from '../shared/library';
import { studioOrigin, type RequestMap } from '../shared/types';
import { compact, errorMessage } from '../shared/utils';

void chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

chrome.runtime.onInstalled.addListener(() => {
  void chrome.contextMenus.removeAll().then(() =>
    chrome.contextMenus.create({
      id: 'peek',
      title: 'Inspect with Peek',
      documentUrlPatterns: ['https://*/*', 'http://*/*'],
      contexts: ['page', 'selection', 'link', 'image', 'video'],
    }),
  );
  void syncSites();
});
chrome.runtime.onStartup.addListener(() => {
  void syncSites();
});
chrome.permissions.onRemoved.addListener(() => {
  void syncSites();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || (!changes.settings && !changes.saved)) return;
  if (changes.settings) void syncSites();
  void chrome.tabs.query({}).then((tabs) => {
    for (const tab of tabs) {
      if (tab.id)
        void chrome.tabs.sendMessage(tab.id, { action: 'refresh' }, { frameId: 0 }).catch(() => {});
    }
  });
});

function run(tab: chrome.tabs.Tab, command: Parameters<typeof activate>[1]) {
  void activate(tab, command).catch(async () => {
    if (!tab.id) return;
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' }).catch(() => {});
    await chrome.action
      .setTitle({ tabId: tab.id, title: 'Peek needs a regular web page' })
      .catch(() => {});
  });
}
chrome.commands.onCommand.addListener(async (name, tab) => {
  if (name !== 'inspect') return;
  const target = tab || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  if (target) run(target, { action: 'inspect' });
});
chrome.contextMenus.onClicked.addListener(
  ({ menuItemId, selectionText, linkUrl, srcUrl, frameId }, tab) => {
    if (menuItemId !== 'peek' || !tab) return;
    run(
      tab,
      frameId
        ? { action: 'inspect' }
        : { action: 'fromMenu', selection: selectionText, srcUrl, linkUrl },
    );
  },
);

const memory = new Map<string, { expiry: number; result: Promise<unknown> }>();
function cached(key: string, task: () => Promise<unknown>) {
  const old = memory.get(key);
  if (old && old.expiry > Date.now()) return old.result;
  if (memory.size >= 48) memory.delete(memory.keys().next().value!);
  const result = task().catch((error) => {
    memory.delete(key);
    throw error;
  });
  memory.set(key, { expiry: Date.now() + 900_000, result });
  return result;
}
type Message = { [K in keyof RequestMap]: { op: K; input: RequestMap[K][0] } }[keyof RequestMap];

async function dispatch(m: Message, sender: chrome.runtime.MessageSender) {
  switch (m.op) {
    case 'settings':
      return preferences();
    case 'library':
      return library();
    case 'change':
      return updateLibrary(m.input.action, m.input.item);
    case 'compare': {
      const item = sanitizeItem(m.input);
      await chrome.storage.session.set({ compare: item });
      await chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html#compare') });
      return;
    }
    case 'open': {
      if (!['settings', 'library'].includes(m.input)) throw new Error('Unknown view.');
      await chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html#' + m.input) });
      return;
    }
    case 'offers': {
      const currency = compact(m.input.currency, 3);
      if ('modelId' in m.input) {
        const { modelId } = m.input;
        return cached(JSON.stringify(['model', modelId, currency]), () => liveModel(modelId, currency));
      }
      const ref = compact(m.input.ref, 50),
        brand = compact(m.input.brand, 60);
      return cached(JSON.stringify(['offers', ref, brand, currency]), () =>
        liveWatch(ref, brand, currency),
      );
    }
    case 'watches': {
      const q = compact(m.input, 100);
      return cached('watch-' + q, () => searchWatches(q));
    }
    case 'topics': {
      const q = compact(m.input, 100);
      return cached('topic-' + q, () => topics(q));
    }
    case 'facts': {
      const id = compact(m.input, 18);
      return cached('facts-' + id, () => topicFacts(id));
    }
    case 'capture': {
      if (sender.frameId !== 0 || !sender.tab?.id || sender.tab.url !== sender.url)
        throw new Error('Only the active page can be captured.');
      return capture(sender.tab, m.input);
    }
    case 'studio': {
      const settings = await preferences();
      if (
        settings.vision !== 'studio' ||
        !settings.studioModel ||
        !(await chrome.permissions.contains({ origins: [studioOrigin] }))
      )
        throw new Error('Connect a local vision model in settings first.');
      return inspectWithStudio(m.input, settings.studioModel);
    }
    default:
      throw new Error('Unknown Peek request.');
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || (sender.frameId && sender.frameId > 0)) return false;
  dispatch(message, sender).then(
    (value) => sendResponse({ ok: true, value }),
    (e) => sendResponse({ ok: false, error: errorMessage(e) }),
  );
  return true;
});
