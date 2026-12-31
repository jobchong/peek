import { matchWatch } from '../catalog';
import { norm } from '../shared/utils';
import { blocked, clean, field, imageUrl, read, webUrl } from './dom';
import { parsePrice, type Price } from './money';
import { addFact, ordered } from './facts';
import type { Evidence } from './index';

export interface AskingSample {
  count: number;
  median: number;
  low: number;
  high: number;
  currency: string;
  url: string;
}
const articleSelector = 'article.wt-listing-item, article.listing-item';
const linkSelector = 'a.listing-item-link, a.wt-listing-item-link, a[href*="--id"]';
const priceSelector = '.wt-listing-item-price';
const mainPrice = '.wt-listing-detail-page-price';
const gallery =
  '.listing-image-gallery-image, .listing-image-gallery-image-wrapper, .js-full-screen-opener, .js-original-image';
const excluded =
  'footer,nav,[role="dialog"],dialog,c24-sales-monitor-preview-app,.sales-monitor-preview-app';
export function isChrono(doc: Document) {
  return /(^|\.)chrono24\.(?:[a-z]{2,3}|(?:co|com)\.[a-z]{2})$/i.test(doc.location?.hostname || '');
}

function ask(node: Element | null): Price | undefined {
  if (!node || blocked(node)) return;
  // Use the prominently displayed converted amount. Price tables may show
  // a second currency. Shipping charges and premium previews are separate.
  return parsePrice(field(node, 70));
}
interface Filter {
  brand: string;
  ref: string;
}
function filterFor(doc: Document): Filter | undefined {
  const slug = doc.location.pathname.match(/\/ref-([\w.-]+)\.htm$/i)?.[1];
  if (!slug) return;
  const headline = read(doc.querySelector('h1'));
  const parts = headline.match(/^(.+?)\s+((?=[A-Z\d./_-]*\d)[A-Z\d./_-]{3,52})$/i);
  if (!parts || norm(slug) !== norm(parts[2])) return;
  return { brand: parts[1], ref: parts[2] };
}

// A reference-filtered results page often omits the reference from its cards.
// Never apply a filter to an explicitly conflicting item or promoted accessory.
function agrees(title: string, filter: Filter) {
  if (
    !norm(title).startsWith(norm(filter.brand)) ||
    /\b(?:replacement|parts only|for (?:a )?(?:rolex|tudor)|strap only|bracelet only)\b/i.test(title)
  )
    return false;
  const direct = matchWatch(title);
  const implied = matchWatch(filter.brand + ' ' + filter.ref);
  if (direct && implied && !direct.matches.some((w) => implied.matches.some((f) => f.ref === w.ref)))
    return false;
  const named = norm(filter.ref).replace(/^m(?=\d)/, '');
  const modelNumbers =
    title.match(
      /\b(?:m?\d{5,6}[a-z]{0,4}(?:-\d{4})?|[a-z]{2,5}\d{3,7}[a-z]{0,2}\d?|\d{3}(?:\.\d{2}){4}\.\d{3})\b/gi,
    ) || [];
  for (const raw of modelNumbers) {
    const key = norm(raw).replace(/^m(?=\d)/, '');
    if (
      key !== named &&
      !(named.endsWith('0001') && key === named.slice(0, -4)) &&
      !(direct && implied && direct.kind === 'reference')
    )
      return false;
  }
  return true;
}

const samples = new WeakMap<Document, { key: string; time: number; data?: AskingSample }>();
function askingSample(doc: Document, filter: Filter, currency: string): AskingSample | undefined {
  const key = filter.ref + '|' + currency + '|' + doc.URL;
  const prior = samples.get(doc);
  const time = Date.now();
  if (prior && prior.key === key && time - prior.time < 1800) return prior.data;
  const ids = new Set<string>();
  const values: number[] = [];
  for (const node of [...doc.querySelectorAll(articleSelector)].slice(0, 120)) {
    const link = node.querySelector(linkSelector);
    const url = link?.getAttribute('href')?.split('?')[0];
    if (!url || ids.has(url) || blocked(node) || node.closest(excluded)) continue;
    const price = ask(node.querySelector(priceSelector));
    if (!price || price.currency !== currency || !agrees(read(link, 225), filter)) continue;
    ids.add(url);
    values.push(price.amount);
  }
  values.sort((a, b) => a - b);
  const count = values.length;
  const median = (values[Math.floor((count - 1) / 2)] + values[Math.floor(count / 2)]) / 2;
  const data =
    count >= 3
      ? {
          count,
          median,
          low: values[0],
          high: values[count - 1],
          currency,
          url: doc.location.origin + doc.location.pathname,
        }
      : undefined;
  samples.set(doc, { key, time, data });
  return data;
}

function grid(el: Element, card: Element): Evidence | null {
  const doc = card.ownerDocument;
  const link = card.querySelector(linkSelector);
  const title = read(link, 230) || clean(card.querySelector('img')?.getAttribute('alt'));
  if (!title) return null;
  const price = ask(card.querySelector(priceSelector));
  const filter = filterFor(doc);
  const inScope = filter && agrees(title, filter) ? filter : undefined;
  const direct = matchWatch(title);
  const inherited = inScope && direct?.kind !== 'reference';
  const image = el.closest('img') || card.querySelector('.listing-item-image img, img');
  // In Chrome the link's stretched pseudo-element can cover all five slides.
  // Anchor to the single photo region, not the small linked caption below it.
  return {
    target: card.querySelector('.listing-item-image') || image || card,
    title: clean(title, 135),
    text: title,
    kind: 'product',
    brand: inScope?.brand,
    reference: inherited ? inScope.ref : undefined,
    fromFilter: !!inherited,
    price,
    url: webUrl(link?.getAttribute('href'), doc),
    image: imageUrl(image),
    facts: {},
    watch: true,
    asking: inScope && price?.currency ? askingSample(doc, inScope, price.currency) : undefined,
  };
}

export function chronoEvidence(el: Element): Evidence | null {
  if (el.closest(excluded)) return null;
  const doc = el.ownerDocument;
  const card = el.closest(articleSelector);
  if (card) return grid(el, card);
  if (
    !/--id\d+\.htm$/i.test(doc.location.pathname) ||
    !el.closest(gallery + ', h1, ' + mainPrice + ', .watch-data-sheet')
  )
    return null;
  const title = read(doc.querySelector('h1'), 180);
  if (!title) return null;
  const facts: Record<string, string> = {};
  let reference = '',
    brand = '',
    otherListings: string | undefined;
  for (const row of [...doc.querySelectorAll('.watch-data-sheet tr')].slice(0, 100)) {
    if (row.children.length !== 2 || blocked(row)) continue;
    const key = read(row.children[0], 48),
      cell = row.children[1];
    let value = read(cell, 140);
    if (/^Reference (?:no\.?|number)$/i.test(key)) {
      const link = cell.querySelector('a');
      reference = read(link) || value;
      const target = webUrl(link?.getAttribute('href'), doc);
      if (target) {
        const url = new URL(target);
        const slug = url.pathname.match(/\/ref-([\w.-]+)\.htm$/i)?.[1];
        if (url.origin === doc.location.origin && slug && norm(reference) === norm(slug))
          otherListings = url.origin + url.pathname;
      }
    } else if (/^Brand$/i.test(key)) brand = value;
    else if (/^Condition$/i.test(key)) value = read(cell.querySelector('button')) || value;
    else if (/^Scope of delivery$/i.test(key)) value = value.replace(/Learn more about.*/i, '').trim();
    if (!/^(Model|Reference number|Brand)$/i.test(key))
      addFact(facts, key, value, /^(Scope of delivery|Bracelet material|Location)$/i.test(key));
  }
  const image =
    el.closest(gallery)?.querySelector('img') ||
    el.closest('img') ||
    doc.querySelector('.listing-image-gallery-image');
  const anchor = el.closest('h1,' + mainPrice) || image || el;
  return {
    target: anchor,
    title,
    kind: 'product',
    text: title,
    facts: ordered(facts),
    reference: reference || undefined,
    brand: brand || undefined,
    otherListings,
    price: ask(doc.querySelector(mainPrice)),
    image: imageUrl(image),
    url: doc.URL,
    watch: true,
  };
}
