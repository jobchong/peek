import { httpOrigins, studioOrigin, type Settings } from './types';
import { updatePreferences } from '../background/storage';

// Call directly from a trusted button or checkbox click so Chrome can show its permission prompt.
export async function everywhere(enable: boolean, settings: Settings) {
  if (enable) {
    const granted = await chrome.permissions.request({ origins: httpOrigins });
    if (!granted)
      throw new Error('Access wasn’t granted. You can still activate Peek one tab at a time.');
    return updatePreferences({ everywhere: true });
  }
  const prefs = await updatePreferences({ everywhere: false });
  await chrome.permissions.remove({ origins: httpOrigins });
  // Specific permissions can be subsumed under an all-sites grant. Reconcile
  // the choices we still actually have instead of silently re-requesting access.
  const granted = await chrome.permissions.getAll();
  const origins = granted.origins ?? [];
  return updatePreferences({
    sites: prefs.sites.filter((site) => origins.includes(site)),
    vision: settings.vision === 'studio' && !origins.includes(studioOrigin) ? 'chrome' : prefs.vision,
  });
}
