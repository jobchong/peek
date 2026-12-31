import { activate } from './background/activate';
import { preferences, updatePreferences } from './background/storage';
import { client } from './shared/channel';
import { altKey, compact, hostname, mac, sitePattern } from './shared/utils';
import { button, el } from './ui/dom';

const $ = (id: string) => document.getElementById(id)!;
const remember = $('remember') as HTMLInputElement;
const feedback = (message: string) => {
  $('feedback').textContent = message;
  $('feedback').hidden = !message;
};
function route(view: 'settings' | 'library') {
  void client.send('open', view).then(() => window.close());
}
async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const pattern = sitePattern(tab?.url);
  let prefs = await preferences();
  let ready = false;
  $('settings').append(button('Settings', () => route('settings'), 'settings', 'iconbtn', true));
  $('links').append(
    button('Saved items', () => route('library'), 'bookmark', 'link'),
    button('Site access', () => route('settings'), 'settings', 'link'),
  );
  if (pattern) {
    try {
      await activate(tab, { action: 'wake' });
      ready = true;
      if (tab.id)
        await Promise.all([
          chrome.action.setBadgeText({ tabId: tab.id, text: '' }),
          chrome.action.setTitle({ tabId: tab.id, title: 'Peek at this page' }),
        ]);
    } catch (error) {
      feedback((error as Error).message);
    }
  }
  $('state').textContent = ready ? 'Active here' : 'Unavailable';
  $('state').classList.toggle('off', !ready);
  $('instruction').textContent = ready ? 'Hold ' + altKey() + ' and hover' : 'Open a web page';
  $('description').textContent = ready
    ? 'Click while holding ' + altKey() + ' to pin details. Or start here to select an object.'
    : 'Peek works on ordinary HTTP and HTTPS pages.';
  const inspect = button(
    'Inspect or frame',
    async () => {
      try {
        await activate(tab, { action: 'inspect' });
        window.close();
      } catch (error) {
        feedback((error as Error).message);
      }
    },
    'focus',
    'solid',
  );
  const key = (await chrome.commands.getAll()).find((c) => c.name === 'inspect')?.shortcut;
  if (key)
    inspect.append(el('span', 'shortcut', mac() ? key.replace('Alt', '⌥').replace('Shift', '⇧') : key));
  $('inspect').append(
    ready ? inspect : button('Open saved items', () => route('library'), 'bookmark', 'solid'),
  );
  const mode = (ambient: boolean) =>
    button(
      ambient ? 'Ambient' : 'On demand',
      async () => {
        prefs = await updatePreferences({ ambient });
        reflect();
      },
      ambient ? 'beam' : 'mouse',
    );
  const onDemand = mode(false),
    ambient = mode(true);
  $('modes').append(onDemand, ambient);
  function reflect() {
    ambient.setAttribute('aria-pressed', String(prefs.ambient));
    onDemand.setAttribute('aria-pressed', String(!prefs.ambient));
    $('modeNote').textContent = prefs.ambient
      ? 'Mark visible items on enabled pages. Click an eye to inspect.'
      : 'Only show details when you ask.';
    remember.checked = prefs.everywhere || (!!pattern && prefs.sites.includes(pattern));
    remember.disabled = prefs.everywhere;
    $('site').textContent = prefs.everywhere
      ? 'All sites enabled in settings'
      : compact(hostname(tab?.url));
    $('siteRow').hidden = !ready;
  }
  reflect();
  remember.addEventListener('change', async () => {
    if (!pattern) return;
    const allowing = remember.checked;
    try {
      const granted = !allowing || (await chrome.permissions.request({ origins: [pattern] }));
      if (!granted) {
        feedback('This tab still works. Access was not saved.');
        return;
      }
      const sites = prefs.sites.filter((p) => p !== pattern);
      if (allowing) sites.push(pattern);
      prefs = await updatePreferences({ sites });
      if (
        !allowing &&
        pattern !== 'https://api.dials.co/*' &&
        !(prefs.vision === 'studio' && pattern === 'http://127.0.0.1/*')
      ) {
        await chrome.permissions.remove({ origins: [pattern] });
      }
      feedback(allowing ? 'Enabled on future visits.' : 'Access ends when you leave this page.');
    } catch {
      feedback('Couldn’t change site access. Check Chrome extension settings.');
    } finally {
      reflect();
    }
  });
}
void start().catch(() => feedback('Open a regular web page and try again.'));
