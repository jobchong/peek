import {
  defaults,
  httpOrigins,
  type Settings,
  type Saved,
  type Item,
  type LibraryAction,
} from '../shared/types';
import { sitePattern } from '../shared/utils';
import { modifyLibrary } from '../shared/library';
import { liveCurrencies } from '../market';

export async function preferences(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get<{ settings?: Settings }>('settings');
  const result: Settings = { ...defaults, ...settings };
  if (!liveCurrencies.includes(result.currency)) result.currency = defaults.currency;
  return result;
}
export async function updatePreferences(changes: Partial<Settings>) {
  const settings = { ...(await preferences()), ...changes };
  await chrome.storage.local.set({ settings });
  return settings;
}
export async function library(): Promise<Saved[]> {
  return (await chrome.storage.local.get<{ saved?: Saved[] }>('saved')).saved ?? [];
}

let writing = Promise.resolve();
export function updateLibrary(action: LibraryAction, item: Item) {
  if (!['save', 'remove', 'observe'].includes(action)) throw new Error('Unknown collection action.');
  const change = writing.then(async () => {
    const old = await library();
    const saved = modifyLibrary(old, action, item);
    if (old !== saved) await chrome.storage.local.set({ saved });
    return saved;
  });
  writing = change.then(
    () => {},
    () => {},
  );
  return change;
}

// Only register scripts for sites explicitly remembered by the user. Provider
// host permissions are never sufficient on their own to activate Peek.
let reconciling = Promise.resolve();
export function syncSites() {
  // Permission and storage events may arrive together. Only this worker
  // registers content scripts, and each change sees the previous result.
  const next = reconciling.then(reconcile);
  reconciling = next.catch(() => {});
  return next;
}

async function reconcile() {
  const prefs = await preferences();
  const granted = await chrome.permissions.getAll();
  const allowed = granted.origins ?? [];
  const everywhere = prefs.everywhere && httpOrigins.every((o) => allowed.includes(o));
  const sites = prefs.sites.filter(
    (site) =>
      sitePattern(site) === site &&
      (allowed.includes(site) || allowed.includes(site.split('//')[0] + '//*/*')),
  );
  if (everywhere !== prefs.everywhere || sites.length !== prefs.sites.length)
    await updatePreferences({ everywhere, sites });
  const matches = everywhere ? httpOrigins : sites;
  const id = 'peek-remembered';
  const [old] = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  if (old && old.matches?.length === matches.length && old.matches.every((x) => matches.includes(x)))
    return;
  if (matches.length) {
    const script: chrome.scripting.RegisteredContentScript = {
      id,
      matches,
      js: ['content.js'],
      persistAcrossSessions: true,
      runAt: 'document_idle',
      allFrames: false,
    };
    if (old) await chrome.scripting.updateContentScripts([script]);
    else await chrome.scripting.registerContentScripts([script]);
  } else if (old) await chrome.scripting.unregisterContentScripts({ ids: [id] });
}
