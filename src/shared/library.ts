import type { Item, Saved, LibraryAction } from './types';
import type { Quote } from '../market';
import { compact, day, cleanSpecs, pageLink, safeLink, hostname } from './utils';

export const saveLimit = 100;

export function sanitizeItem(item: Item): Item {
  const id = compact(item.id, 360),
    title = compact(item.title, 150);
  if (!id || !title) throw new Error('This item has no title to save.');
  return {
    id,
    title,
    category: compact(item.category, 30),
    confidence: item.confidence,
    url: pageLink(item.url),
    brand: compact(item.brand, 60) || undefined,
    ref: compact(item.ref, 80) || undefined,
    specs: cleanSpecs(item.specs),
    description: compact(item.description, 420) || undefined,
    sources: (Array.isArray(item.sources) ? item.sources : [])
      .slice(0, 8)
      .filter((s) => !!safeLink(s?.url))
      .map((s) => ({ label: compact(s.label, 100), url: s.url })),
    price:
      item.price && Number.isFinite(item.price.amount) && item.price.amount > 0
        ? {
            currency: compact(item.price.currency, 3),
            amount: item.price.amount,
            raw: compact(item.price.raw, 50),
          }
        : undefined,
  };
}
export function modifyLibrary(
  saved: Saved[],
  action: LibraryAction,
  input: Item,
  now = new Date(),
): Saved[] {
  const item = sanitizeItem(input);
  const old = saved.find((s) => s.item.id === item.id);
  const rest = saved.filter((s) => s.item.id !== item.id);
  if (action === 'remove') return rest;
  if (action === 'observe' && (!old || ['suggestion', 'name', 'visual'].includes(item.confidence)))
    return saved;
  if (!old && saved.length >= saveLimit)
    throw new Error('Your collection has 100 items. Remove one to save another.');
  const observations = [...(old?.observations ?? [])];
  const price = item.price;
  // Treat observations as asking prices. Never assign a currency to an ambiguous symbol.
  if (item.url && price && /^[A-Z]{3}$/.test(price.currency) && price.currency !== 'XXX') {
    const quote: Quote = {
      type: 'ask',
      ref: item.ref || '',
      amount: price.amount,
      currency: price.currency,
      date: day(now),
      source: 'Saved listing',
      url: item.url,
      note: hostname(item.url),
    };
    const previous = observations.find((q) => q.url === quote.url && q.currency === quote.currency);
    if (previous?.amount !== quote.amount || previous.date !== quote.date) observations.unshift(quote);
    else if (action === 'observe') return saved;
  } else if (action === 'observe') return saved;
  // One reference may be offered by several sellers. Keep the original
  // bookmark and seller details together. Other offers only enter history.
  let snapshot = item;
  if (action === 'observe' && old) {
    snapshot =
      old.item.url && old.item.url !== item.url
        ? old.item
        : { ...old.item, url: item.url, price: item.price };
  }
  const entry: Saved = {
    item: snapshot,
    savedAt: old?.savedAt ?? now.toISOString(),
    observations: observations.slice(0, 30),
  };
  return [entry, ...rest];
}
