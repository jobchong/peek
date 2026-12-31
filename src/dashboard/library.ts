import { marketGuide, type Quote } from '../market';
import { client } from '../shared/channel';
import { saveLimit } from '../shared/library';
import { orderSpecs } from '../shared/reading';
import type { Item, Saved } from '../shared/types';
import {
  altKey,
  dateLabel,
  errorMessage,
  formatPrice,
  hostname,
  itemTitle,
  money,
} from '../shared/utils';
import { ranked } from '../shared/search';
import { button, div, el, external, icon, text } from '../ui/dom';
import {
  caution,
  heading,
  identity,
  itemSearch,
  priceLabels,
  quotes,
  searchField,
  sources,
} from './common';

function emptyLibrary() {
  const catalog = el('a', 'solid', icon('columns', 16), 'Compare watches');
  catalog.href = '#compare';
  return div(
    'panel blank',
    div('bookmark-art', icon('bookmark', 32)),
    el('h2', '', 'Your saved items will appear here'),
    el(
      'p',
      '',
      'Open Peek on a page, hold ',
      el('kbd', '', altKey()),
      ' and click an item to pin its details. Choose ',
      el('strong', '', 'Save'),
      ' to keep it here with its price history.',
    ),
    catalog,
  );
}

function ledger(title: string, rows: Quote[], saved = false) {
  const list = el('ul', 'ledger');
  for (const q of rows) {
    const origin = saved ? hostname(q.url) : q.source;
    list.append(
      el(
        'li',
        'record',
        div(
          '',
          el('strong', '', money(q.amount, q.currency)),
          text('sub', (saved ? '' : priceLabels[q.type] + ' · ') + dateLabel(q.date)),
        ),
        div('record-link', external(origin, q.url), !saved && q.note ? text('sub', q.note) : null),
      ),
    );
  }
  const details = el(
    'details',
    'item-section',
    el(
      'summary',
      'row',
      text('', title),
      div('actions', text('sub', String(rows.length)), icon('arrow', 15)),
    ),
    list,
  );
  details.open = saved;
  return details;
}

function savedDetails(entry: Saved, compare: (item: Item) => void) {
  const { item, observations, savedAt } = entry;
  const summary = el('article', 'panel saved-detail');
  summary.setAttribute('aria-label', 'Item details');
  const remove = button('Remove', confirmRemoval, undefined, 'btn remove');
  const actions = div(
    'actions',
    button('Compare', () => compare(item), 'columns', 'solid'),
    remove,
  );
  const response = div('response');
  response.setAttribute('role', 'status');
  function confirmRemoval() {
    const cancel = button(
      'Cancel',
      () => {
        response.replaceChildren();
        remove.focus();
      },
      undefined,
      'btn',
    );
    const confirm = button(
      'Remove item',
      async () => {
        cancel.disabled = confirm.disabled = true;
        try {
          await client.send('change', { action: 'remove', item });
        } catch (e) {
          response.replaceChildren(div('notice error', errorMessage(e)));
        }
      },
      undefined,
      'solid danger',
    );
    response.replaceChildren(
      div(
        'confirm row',
        text('', 'Remove this item and its price history?'),
        div('actions', cancel, confirm),
      ),
    );
    cancel.focus();
  }
  summary.append(
    div('row item-head', identity(item), actions),
    response,
    div(
      'saved-date sub',
      'Saved ' + dateLabel(savedAt),
      item.url ? external(hostname(item.url), item.url) : null,
    ),
  );
  const warning = caution(item);
  if (warning) summary.append(div('notice', icon('info'), warning));
  if (item.description) summary.append(el('p', 'description', item.description));
  if (item.price) {
    const unknown = !item.price.currency || item.price.currency === 'XXX';
    summary.append(
      div(
        'last-price row',
        div(
          '',
          el('strong', '', 'Last listed price'),
          unknown && text('sub', 'Currency unclear. Excluded from history.'),
        ),
        el('strong', 'amount', formatPrice(item.price)),
      ),
    );
  }
  const specs = Object.entries(orderSpecs(item.specs));
  if (specs.length) {
    const fields = el('dl', 'facts');
    for (const [key, val] of specs) fields.append(div('row', el('dt', '', key), el('dd', '', val)));
    summary.append(fields);
  }
  if (observations.length) summary.append(ledger('Saved price history', observations, true));
  else if (item.category === 'Watch' || item.price || item.category === 'Product')
    summary.append(
      el(
        'p',
        'item-section sub',
        'Pin this item again on a priced listing to record its asking price here.',
      ),
    );
  const market = quotes(item);
  if (market.length) {
    const prices = ledger('Published prices', market);
    prices.append(el('p', 'sub', 'Prices refer to individual examples. Condition, fees and tax vary.'));
    const guide = item.ref && marketGuide(item.ref);
    if (guide) prices.append(external('Price history on Watch Markets', guide.url));
    summary.append(prices);
  }
  if (item.sources.length)
    summary.append(div('item-section', el('h3', '', 'Sources'), sources({ ...item, url: undefined })));
  return summary;
}

export function showLibrary(
  root: HTMLElement,
  initial: Saved[],
  selectedId: string,
  compare: (item: Item) => void,
) {
  let rows = initial;
  let active = selectedId;
  const count = el('p');
  const list = div('items');
  const detail = div('detail');
  const { field, input } = searchField('Search saved items', () => filter());
  const headingRow = heading('Saved items', '', field);
  headingRow.querySelector('p')!.replaceWith(count);
  const layout = div('saved-layout', list, detail);
  root.append(headingRow, layout);

  function filter() {
    const score = itemSearch(input.value);
    const filtered = ranked(rows, (row) => score(row.item));
    field.hidden = !rows.length;
    layout.classList.toggle('is-empty', !filtered.length);
    detail.hidden = !filtered.length;
    count.textContent =
      rows.length === 0
        ? 'Your collection stays in this browser.'
        : rows.length +
          (rows.length === 1 ? ' item' : ' items') +
          ' on this device' +
          (rows.length >= saveLimit ? ' · Collection full' : '');
    if (!filtered.length) {
      list.replaceChildren(
        !rows.length
          ? emptyLibrary()
          : div(
              'panel no-results',
              el('h2', '', 'No matching items'),
              button(
                'Clear search',
                () => {
                  input.value = '';
                  filter();
                  input.focus();
                },
                'x',
                'btn outline',
              ),
            ),
      );
      detail.replaceChildren();
      return;
    }
    const current = filtered.find((s) => s.item.id === active) ?? filtered[0];
    active = current.item.id;
    const menu = el('ul', 'panel item-list');
    menu.setAttribute('aria-label', 'Saved items');
    const select = (entry: Saved, btn: HTMLButtonElement) => {
      active = entry.item.id;
      menu.querySelector('[aria-current]')?.removeAttribute('aria-current');
      btn.setAttribute('aria-current', 'true');
      detail.replaceChildren(savedDetails(entry, compare));
    };
    for (const entry of filtered) {
      const { item } = entry;
      const btn = button('', () => select(entry, btn), undefined, 'list-button');
      btn.setAttribute('aria-label', itemTitle(item) + (item.ref ? ' · ' + item.ref : ''));
      const meta = item.ref || (item.url ? hostname(item.url) : item.category);
      btn.append(
        div('tile-icon', icon(item.category === 'Watch' ? 'watch' : 'bookmark', 19)),
        div('list-label', el('strong', '', itemTitle(item)), text('sub', meta)),
        icon('arrow', 15),
      );
      menu.append(el('li', '', btn));
      if (entry === current) select(entry, btn);
    }
    list.replaceChildren(menu);
  }
  filter();
  return (updated: Saved[]) => {
    rows = updated;
    filter();
  };
}
