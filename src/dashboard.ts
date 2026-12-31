import { library, preferences } from './background/storage';
import { showCompare } from './dashboard/compare';
import { showLibrary } from './dashboard/library';
import { showSettings } from './dashboard/settings';
import { sanitizeItem } from './shared/library';
import type { Item, Saved, Settings } from './shared/types';
import { errorMessage } from './shared/utils';
import { button, div, el, icon } from './ui/dom';

const view = document.querySelector('main')!;
const nav = document.querySelector('nav')!;
const pages = {
  library: ['Saved items', 'bookmark'],
  compare: ['Compare', 'columns'],
  settings: ['Settings', 'settings'],
} as const;

async function main() {
  const [saved, prefs, incoming] = await Promise.all([
    library(),
    preferences(),
    chrome.storage.session.get<{ compare?: Item }>('compare'),
  ]);
  const selected: Item[] = [];
  // Only an incoming Compare tab should start with a card from the page.
  // Keep this tab's other choices separate from subsequent comparisons.
  if (incoming.compare && location.hash === '#compare') selected.push(sanitizeItem(incoming.compare));

  let rows = saved;
  let settings = prefs;
  let refreshItems: ((rows: Saved[]) => void) | undefined;
  let refreshSettings: ((settings: Settings) => void) | undefined;
  let focusId = '';
  for (const [route, [title, glyph]] of Object.entries(pages)) {
    const link = el('a', 'btn', icon(glyph), title);
    link.href = '#' + route;
    nav.append(link);
  }

  function navigate() {
    const page =
      location.hash === '#settings' ? 'settings' : location.hash === '#compare' ? 'compare' : 'library';
    document.title = pages[page][0] + ' · Peek';
    for (const link of nav.querySelectorAll('a')) {
      const active = link.hash === '#' + page;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const root = div('dashboard ' + page);
    view.replaceChildren(root);
    refreshItems = refreshSettings = undefined;
    if (page === 'settings') {
      refreshSettings = showSettings(root, settings);
    } else if (page === 'compare') {
      refreshItems = showCompare(root, rows, selected);
    } else {
      refreshItems = showLibrary(root, rows, focusId, (item) => {
        focusId = item.id;
        if (!selected.some((i) => i.id === item.id)) {
          if (selected.length === 3) selected.length = 0;
          selected.unshift(item);
        }
        location.hash = '#compare';
      });
    }
    window.scrollTo(0, 0);
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.saved) {
      rows = (changes.saved.newValue as Saved[]) ?? [];
      refreshItems?.(rows);
    }
    if (changes.settings) {
      void preferences().then((latest) => {
        settings = latest;
        refreshSettings?.(settings);
      });
    }
  });
  window.addEventListener('hashchange', () => {
    navigate();
    view.focus({ preventScroll: true });
  });
  navigate();
}
void main().catch((error) =>
  view.replaceChildren(
    div(
      'notice error',
      errorMessage(error),
      button('Retry', () => location.reload()),
    ),
  ),
);
