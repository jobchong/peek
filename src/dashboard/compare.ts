import { matchWatch, watches } from '../catalog';
import type { Quote } from '../market';
import { watchItem, orderSpecs } from '../shared/reading';
import { ranked } from '../shared/search';
import type { Item, Saved } from '../shared/types';
import { dateLabel, formatPrice, itemTitle, money } from '../shared/utils';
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

const catalog = watches
  .map((w) => watchItem(w, 'selected'))
  .sort((a, b) => itemTitle(a).localeCompare(itemTitle(b)));
const limit = 3;

function picker(saved: Saved[], chosen: Item[], pick: (item: Item) => void, cancel: () => void) {
  const used = new Set(chosen.map((item) => item.id));
  const library = saved.map((s) => s.item).filter((item) => !used.has(item.id));
  const savedIds = new Set(library.map((i) => i.id));
  const models = catalog.filter((item) => !used.has(item.id) && !savedIds.has(item.id));
  const title = ['Choose an item', 'Add a second item', 'Add a third item'][chosen.length];
  const results = div('picker-results');
  const { field, input } = searchField('Search by name, brand or reference', update);
  const box = div(
    'panel picker',
    div('row', el('h2', '', title), chosen.length >= 2 && button('Cancel', cancel, undefined, 'btn')),
    field,
    results,
  );
  function update(query: string) {
    const matches = query.trim() ? (matchWatch(query)?.matches ?? []) : [];
    const score = itemSearch(query);
    results.replaceChildren();
    results.scrollTop = 0;
    for (const [title, options] of [
      ['Saved items', library],
      ['Watch catalog', models],
    ] as const) {
      const visible = ranked(
        options,
        (item) =>
          score(item) || Number(matches.some((w) => w.ref === item.ref && w.brand === item.brand)),
      );
      if (!visible.length) continue;
      const list = el('ul');
      for (const item of visible) {
        const option = button('', () => pick(item), undefined, 'list-button');
        option.append(
          div(
            'list-label',
            el('strong', '', itemTitle(item)),
            text(
              'sub',
              [item.ref || item.category, item.specs.Diameter || item.specs['Case width']]
                .filter(Boolean)
                .join(' · '),
            ),
          ),
          icon('plus', 16),
        );
        list.append(el('li', '', option));
      }
      results.append(el('h3', 'eyebrow', title + ' · ' + visible.length), list);
    }
    if (!results.children.length)
      results.append(el('p', 'nothing', 'No matches. Try a shorter name or reference.'));
  }
  update('');
  return { box, input };
}

function showQuote(q: Quote) {
  return div(
    'quote',
    el('strong', '', money(q.amount, q.currency)),
    text('sub', dateLabel(q.date)),
    external(q.source, q.url),
    q.note && text('sub', q.note),
  );
}

function comparison(items: Item[], remove: (item: Item) => void) {
  const table = el('table', 'comparison');
  table.setAttribute('aria-label', 'Side-by-side comparison');
  const row = (label: string, cells: (Node | string | undefined)[]) => {
    const tr = el('tr');
    const heading = el('th', '', label);
    heading.scope = 'row';
    tr.append(heading);
    for (const cell of cells) tr.append(el('td', '', cell || text('missing', '—')));
    return tr;
  };
  const header = el('tr', '', el('th', '', text('eyebrow', 'Item')));
  for (const item of items) {
    const warning = caution(item);
    const cell = el(
      'th',
      '',
      div(
        'compare-head',
        identity(item, 'h3'),
        button('Remove ' + itemTitle(item), () => remove(item), 'x', 'iconbtn', true),
      ),
      warning && el('p', 'sub', warning),
    );
    cell.scope = 'col';
    header.append(cell);
  }
  table.append(el('thead', '', header));
  const body = el('tbody');
  if (items.some((item) => item.description))
    body.append(
      row(
        'Description',
        items.map((i) => i.description),
      ),
    );
  const keys = Object.keys(orderSpecs(Object.assign(Object.create(null), ...items.map((i) => i.specs))));
  for (const key of keys) {
    const cells = items.map((i) => i.specs[key]);
    const tr = row(key, cells);
    if (cells.every((value) => value === cells[0])) tr.classList.add('same');
    body.append(tr);
  }
  if (items.some((i) => i.price))
    body.append(
      row(
        'Listed on page',
        items.map((i) => i.price && formatPrice(i.price)),
      ),
    );
  const records = items.map(quotes);
  for (const type of ['sale', 'retail', 'ask', 'estimate'] as const) {
    const newest = records.map((prices) => prices.find((q) => q.type === type));
    if (newest.some(Boolean))
      body.append(
        row(
          priceLabels[type],
          newest.map((q) => q && showQuote(q)),
        ),
      );
  }
  const links = items.map(sources);
  if (links.some((l) => l.childElementCount))
    body.append(
      row(
        'Sources',
        links.map((l) => (l.childElementCount ? l : undefined)),
      ),
    );
  table.append(body);
  const wrap = div('table-wrap', table);
  wrap.tabIndex = 0;
  const panel = div('panel comparison-panel', wrap);
  if (records.some((r) => r.length))
    panel.append(
      el(
        'p',
        'sub',
        'The latest example on file appears for each price type. Prices keep their source currencies. Condition, fees and tax vary.',
      ),
    );
  if (body.querySelector('.same')) {
    const toggle = el('input');
    toggle.type = 'checkbox';
    toggle.addEventListener('change', () => table.classList.toggle('differences', toggle.checked));
    panel.prepend(el('label', 'actions differences-control', toggle, 'Hide identical specs'));
  }
  return panel;
}

export function showCompare(root: HTMLElement, initial: Saved[], chosen: Item[]) {
  let saved = initial;
  let adding = false;
  function display(focus = false) {
    const size = chosen.length;
    const controls = div('actions');
    const redraw = () => {
      adding = false;
      display(true);
    };
    const remove = (item: Item) => {
      chosen.splice(chosen.indexOf(item), 1);
      redraw();
    };
    if (size > 0)
      controls.append(
        button(
          'Clear',
          () => {
            chosen.length = 0;
            redraw();
          },
          undefined,
          'btn',
        ),
      );
    if (size === 2 && !adding)
      controls.append(
        button(
          'Add item',
          () => {
            adding = true;
            display(true);
          },
          'plus',
          'solid',
        ),
      );
    const title = heading(
      'Compare',
      'Choose up to three saved items or watches from the local catalog.',
      controls,
    );
    const content = div('compare-content');
    root.replaceChildren(title, content);
    if (size === 1) {
      const item = chosen[0];
      const price = quotes(item)[0];
      const features = el('dl', 'facts');
      for (const [key, value] of Object.entries(orderSpecs(item.specs)).slice(0, 5))
        features.append(div('row', el('dt', '', key), el('dd', '', value)));
      content.classList.add('pair');
      content.append(
        div(
          'panel first-item',
          div(
            'row item-head',
            identity(item),
            button('Remove ' + itemTitle(item), () => remove(item), 'x', 'iconbtn', true),
          ),
          caution(item) && el('p', 'description sub', caution(item)),
          item.description && el('p', 'description', item.description),
          item.price &&
            div('last-price row', 'Listed on page', el('strong', '', formatPrice(item.price))),
          features,
          price && div('item-section', el('h3', '', priceLabels[price.type]), showQuote(price)),
          sources(item),
        ),
      );
    }
    if (size < 2 || adding) {
      const { box, input } = picker(
        saved,
        chosen,
        (item) => {
          if (chosen.length < limit && !chosen.some((i) => i.id === item.id)) chosen.push(item);
          redraw();
        },
        redraw,
      );
      content.append(box);
      if (focus) input.focus();
    } else if (focus) {
      title.querySelector('h1')!.tabIndex = -1;
      title.querySelector('h1')!.focus({ preventScroll: true });
    }
    if (size >= 2) content.append(comparison(chosen, remove));
  }
  display();
  return (items: Saved[]) => {
    saved = items;
    if (chosen.length < 2 || adding) display();
  };
}
