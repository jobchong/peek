import { offlineQuotes, type Quote } from '../market';
import type { Item } from '../shared/types';
import { hostname, itemTitle, norm } from '../shared/utils';
import { div, el, external, icon, text } from '../ui/dom';

export function heading(title: string, subtitle: string, action?: HTMLElement) {
  return div('page-heading row', div('', el('h1', '', title), el('p', '', subtitle)), action);
}

export function searchField(label: string, onInput: (value: string) => void) {
  const input = el('input');
  input.type = 'search';
  input.placeholder = label;
  input.setAttribute('aria-label', label);
  input.maxLength = 120;
  input.autocomplete = 'off';
  input.addEventListener('input', () => onInput(input.value));
  const field = el('label', 'search', icon('search', 17), input);
  return { field, input };
}

export function includesQuery(item: Item, query: string) {
  const haystack = norm(
    [itemTitle(item), item.ref, item.category, item.url && hostname(item.url)].join(' '),
  );
  return query
    .trim()
    .split(/\s+/)
    .every((part) => haystack.includes(norm(part)));
}

export function identity(item: Item, level: 'h2' | 'h3' = 'h2') {
  const name =
    item.brand && item.title.toLowerCase().startsWith(item.brand.toLowerCase() + ' ')
      ? item.title.slice(item.brand.length).trim()
      : item.title;
  return div(
    'identity',
    text('eyebrow', item.brand || item.category),
    el(level, '', name),
    item.ref && text('reference', item.ref),
  );
}

export function sources(item: Item) {
  const links = div('source-list');
  if (item.url) links.append(external(hostname(item.url), item.url));
  for (const s of item.sources) {
    if (s.url !== item.url) links.append(external(s.label || hostname(s.url), s.url));
  }
  return links;
}

export function caution(item: Item) {
  if (item.confidence === 'name') return 'Possible match. Confirm the model reference.';
  if (item.confidence === 'visual' || item.confidence === 'suggestion')
    return 'Suggested match. Confirm the item before using its details.';
  return '';
}

// Only attach catalog prices to identified watches. An unrelated saved product
// can share the same numerical SKU as a watch.
export function quotes(item: Item) {
  return item.category === 'Watch' && item.id.startsWith('watch:') && item.ref
    ? offlineQuotes(item.ref)
    : [];
}

export const priceLabels: Record<Quote['type'], string> = {
  sale: 'Recorded sale',
  ask: 'Asking price',
  retail: 'Retail price',
  estimate: 'Estimate',
};
