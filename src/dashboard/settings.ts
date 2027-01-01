import { updatePreferences } from '../background/storage';
import { liveCurrencies } from '../market';
import { everywhere } from '../shared/prefs';
import { studioOrigin, type Settings } from '../shared/types';
import { altKey, errorMessage } from '../shared/utils';
import { availability, prepare, studioModels } from '../shared/vision';
import { button, div, el, icon, text, type Icon } from '../ui/dom';

function group(title: string, glyph: Icon, ...children: HTMLElement[]) {
  return el('section', 'panel setting-group', el('h2', '', icon(glyph, 19), title), ...children);
}

function menu(
  label: string,
  value: string,
  choices: [string, string][],
  action: (value: string) => void,
) {
  const control = el('select');
  control.setAttribute('aria-label', label);
  for (const [key, title] of choices) control.append(new Option(title, key));
  control.value = value;
  control.addEventListener('change', () => action(control.value));
  return control;
}

function setting(title: string, note: string, control: HTMLElement) {
  return el(
    'label',
    'control setting',
    div('', el('strong', '', title), el('small', '', note)),
    control,
  );
}

function toggle(title: string, note: string, enabled: boolean, action: (value: boolean) => void) {
  const control = el('input');
  control.type = 'checkbox';
  control.setAttribute('role', 'switch');
  control.setAttribute('aria-label', title);
  control.checked = enabled;
  control.addEventListener('change', (event) => {
    if (event.isTrusted) action(control.checked);
  });
  return setting(title, note, control);
}

// A remembered website, LM Studio, and a required extension permission can
// share one host. Only release an optional grant when no use remains.
async function release(origin: string, prefs: Settings) {
  if (
    prefs.sites.includes(origin) ||
    prefs.everywhere ||
    (origin === studioOrigin && prefs.vision === 'studio') ||
    chrome.runtime.getManifest().host_permissions?.includes(origin)
  )
    return;
  await chrome.permissions.remove({ origins: [origin] });
}

const chromeLabels = {
  checking: 'Checking',
  unavailable: 'Unavailable',
  downloadable: 'Download available',
  downloading: 'Downloading',
  available: 'Ready',
};

export function showSettings(root: HTMLElement, initial: Settings) {
  let prefs = initial;
  let status: keyof typeof chromeLabels = 'checking';
  let progress = 0,
    preparing = false;
  let busy = false;
  let connected = false;
  let models: string[] = [];
  let studioMessage = '';
  let contacting = false;
  const notice = div('settings-notice');
  notice.setAttribute('role', 'status');
  const columns = div('settings-grid');
  root.append(
    div(
      'page-heading row',
      div('', el('h1', '', 'Settings'), el('p', '', 'Changes apply to this Chrome profile.')),
      notice,
    ),
    columns,
  );

  async function apply(change: () => Promise<Settings>) {
    if (busy) return;
    busy = true;
    notice.replaceChildren();
    try {
      prefs = await change();
      notice.replaceChildren(div('notice', icon('check'), 'Saved'));
    } catch (error) {
      notice.replaceChildren(div('notice error', icon('info'), errorMessage(error)));
    } finally {
      busy = false;
      render();
    }
  }
  const save = (changes: Partial<Settings>) => apply(() => updatePreferences(changes));

  function browsing() {
    const mode = (ambient: boolean) => {
      const b = button(
        ambient ? 'Ambient' : 'On demand',
        () => save({ ambient }),
        ambient ? 'beam' : 'mouse',
      );
      b.setAttribute('aria-pressed', String(ambient === prefs.ambient));
      return b;
    };
    const modes = div('segment', mode(false), mode(true));
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', 'Inspection mode');
    return group(
      'Inspection mode',
      'mouse',
      modes,
      el(
        'p',
        'hint',
        prefs.ambient
          ? 'Peek marks visible items on enabled pages. Hover over an eye to preview an item. Click to pin.'
          : 'On an enabled page, hold ' +
              altKey() +
              ' and hover for details. Click while holding ' +
              altKey() +
              ' to pin them.',
      ),
    );
  }

  function sites() {
    const all = toggle(
      'Enable on all sites',
      'Allow Peek to run automatically on ordinary HTTP and HTTPS pages.',
      prefs.everywhere,
      (value) => apply(() => everywhere(value, prefs)),
    );
    const list = div('site-list');
    for (const origin of prefs.sites) {
      const name = origin.replace(/\/\*$/, '');
      const remove = button(
        'Remove',
        () =>
          apply(async () => {
            const latest = await updatePreferences({ sites: prefs.sites.filter((s) => s !== origin) });
            await release(origin, latest);
            return latest;
          }),
        undefined,
        'btn remove',
      );
      remove.setAttribute('aria-label', 'Remove ' + name);
      list.append(div('row site', text('', name), remove));
    }
    const remembered = div(
      'setting',
      el('h3', '', 'Remembered sites'),
      list,
      el(
        'p',
        'hint',
        prefs.everywhere
          ? 'All sites are enabled. Turning this off keeps only sites with separate Chrome permissions.'
          : 'To add a site, open Peek there and turn on “Always enable on this site”.',
      ),
    );
    return group('Site access', 'link', all, remembered);
  }

  function pricing() {
    return group(
      'Watch prices',
      'watch',
      setting(
        'Listing currency',
        'Applies to Dials listings. Saved prices keep their original currency.',
        menu(
          'Listing currency',
          prefs.currency,
          liveCurrencies.map((c) => [c, c]),
          (currency) => save({ currency }),
        ),
      ),
      toggle(
        'Check Dials on pin',
        'For a confirmed watch reference, check Dials for listings in your chosen currency when you pin the card.',
        prefs.autoMarket,
        (autoMarket) => save({ autoMarket }),
      ),
    );
  }

  async function download() {
    if (preparing) return;
    preparing = true;
    progress = 0;
    try {
      const ready = prepare((percent) => {
        progress = percent;
        const meter = columns.querySelector('progress');
        if (meter) meter.value = progress;
      });
      render();
      await ready;
    } catch (e) {
      notice.replaceChildren(div('notice error', icon('info'), errorMessage(e)));
    } finally {
      preparing = false;
      status = await availability();
      render();
    }
  }
  function chromeModel() {
    const state = preparing ? 'downloading' : status;
    const note =
      state === 'unavailable'
        ? 'Chrome’s image model isn’t available on this device. You can still inspect page text and search by name.'
        : state === 'downloadable'
          ? 'Download Chrome’s model to identify selected images on this device. The download can be large.'
          : 'Chrome processes selected images on this device.';
    const box = div(
      'setting',
      div(
        'row',
        el('h3', '', 'Chrome AI'),
        text('pill' + (state === 'available' ? '' : ' off'), chromeLabels[state]),
      ),
      el('p', 'hint', note),
    );
    if (state === 'downloadable')
      box.append(button('Download model', download, undefined, 'btn outline'));
    if (preparing) {
      const meter = el('progress');
      meter.max = 100;
      meter.value = progress;
      meter.setAttribute('aria-label', 'Chrome model download');
      box.append(meter);
    } else if (state === 'downloading' || state === 'unavailable') {
      box.append(
        button(
          'Check again',
          async () => {
            status = await availability();
            render();
          },
          undefined,
          'link',
        ),
      );
    }
    return box;
  }

  async function connect() {
    if (contacting) return;
    contacting = true;
    studioMessage = '';
    try {
      const granted = await chrome.permissions.request({ origins: [studioOrigin] });
      if (!granted) {
        studioMessage = 'Access wasn’t granted. LM Studio needs permission for 127.0.0.1.';
        return;
      }
      connected = true;
      render();
      const result = await studioModels();
      models = Array.from(new Set(result));
      if (!models.length) studioMessage = 'No models found. Load a vision model and refresh.';
    } catch {
      studioMessage = 'Couldn’t reach LM Studio. Start the local server on port 1234, then retry.';
    } finally {
      contacting = false;
      render();
    }
  }

  function disconnect() {
    return apply(async () => {
      const latest = await updatePreferences({
        studioModel: '',
        vision: prefs.vision === 'studio' ? 'off' : prefs.vision,
      });
      models = [];
      connected = false;
      studioMessage = '';
      await release(studioOrigin, latest);
      return latest;
    });
  }

  function studio() {
    const configured = !!prefs.studioModel;
    const box = div(
      'setting studio',
      div(
        'row',
        el('h3', '', 'LM Studio'),
        text(
          'pill' + (configured && connected ? '' : ' off'),
          configured && connected ? 'Configured' : 'Optional',
        ),
      ),
      el(
        'p',
        'hint',
        'Use a local vision model at 127.0.0.1:1234. Only the crop you choose to identify goes to this server. No API key is needed.',
      ),
    );
    if (configured || models.length) {
      const available = Array.from(new Set([prefs.studioModel, ...models].filter(Boolean)));
      const select = menu(
        'LM Studio model',
        prefs.studioModel,
        [['', 'Choose a vision model'], ...available.map((m): [string, string] => [m, m])],
        (model) => {
          if (model) void save({ studioModel: model, vision: 'studio' });
        },
      );
      select.options[0].disabled = true;
      select.disabled = !connected || contacting;
      box.append(
        select,
        el('p', 'hint', 'Choosing a model enables LM Studio for image identification.'),
      );
    }
    if (studioMessage) box.append(div('notice error', studioMessage));
    const load = button(
      contacting
        ? 'Connecting…'
        : !connected
          ? 'Connect LM Studio'
          : studioMessage
            ? 'Retry'
            : 'Refresh models',
      connect,
      'link',
      'btn outline',
    );
    load.disabled = contacting;
    const controls = div('actions', load);
    if (connected || configured) {
      const stop = button('Disconnect', disconnect, undefined, 'btn remove');
      stop.disabled = contacting;
      controls.append(stop);
    }
    box.append(controls);
    return box;
  }

  function vision() {
    const source = menu(
      'Image model',
      prefs.vision,
      [
        ['chrome', 'Chrome AI'],
        ['studio', 'LM Studio'],
        ['off', 'Off'],
      ],
      (value) => save({ vision: value as Settings['vision'] }),
    );
    source.options[1].disabled = !connected || !prefs.studioModel;
    return group(
      'Vision',
      'focus',
      setting('Image model', 'Used when you ask Peek to identify a crop.', source),
      chromeModel(),
      studio(),
    );
  }

  function privacy() {
    return group(
      'Privacy',
      'info',
      el(
        'p',
        'hint',
        'Saved items, page links and price history stay in this browser. Peek keeps up to 30 listing observations per item.',
      ),
      el(
        'p',
        'hint',
        'Manufacturer links and catalog matches work offline. Online watch searches send the search terms to Dials. Topic searches use Wikipedia and Wikidata. These lookups omit the page image and address.',
      ),
    );
  }

  function render() {
    if (!root.isConnected) return;
    // Storage updates may arrive from another tab or the extension popup.
    const old = Array.from(columns.querySelectorAll('input,select,button'));
    const focused = old.findIndex((node) => node === document.activeElement);
    columns.replaceChildren(
      div('setting-stack', browsing(), sites(), pricing()),
      div('setting-stack', vision(), privacy()),
    );
    if (focused >= 0)
      columns
        .querySelectorAll<HTMLElement>('input,select,button')
        [focused]?.focus({ preventScroll: true });
  }

  render();
  void availability().then((next) => {
    status = next;
    render();
  });
  function checkGrant() {
    if (prefs.studioModel) {
      void chrome.permissions.contains({ origins: [studioOrigin] }).then((allowed) => {
        connected = allowed;
        if (!allowed) studioMessage = 'Access was removed. Reconnect to use this model.';
        render();
      });
    } else if (
      !prefs.everywhere &&
      !prefs.sites.includes(studioOrigin) &&
      !chrome.runtime.getManifest().host_permissions?.includes(studioOrigin)
    ) {
      // Permission may have been granted before a failed request or before a
      // model was selected. Keep Disconnect available across page reloads.
      void chrome.permissions.getAll().then(({ origins }) => {
        if (!origins?.includes(studioOrigin) || contacting) return;
        connected = true;
        render();
      });
    }
  }
  checkGrant();
  return (newPrefs: Settings) => {
    const changed =
      newPrefs.studioModel !== prefs.studioModel || newPrefs.everywhere !== prefs.everywhere;
    prefs = newPrefs;
    if (changed) checkGrant();
    render();
  };
}
