import { catalogWatch, matchWatch, titleBrand } from '../catalog';
import { manufacturerProduct, needsVariant } from '../catalog/manufacturers';
import { norm, referenceKey } from '../shared/utils';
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
function referenceUrl(doc: Document, href: string | undefined, brand: string, ref: string) {
  if (!href || !ref) return;
  const url = new URL(href);
  const slug = url.pathname.match(/\/ref-([\w.-]+)\.htm$/i)?.[1];
  if (url.origin !== doc.location.origin || !slug) return;
  if (referenceKey(brand, ref) === referenceKey(brand, slug)) return url.origin + url.pathname;
}

// A card may have a separate reference link, or give the whole SKU in
// its title. Keep variant suffixes together before looking for a product.
function cardReference(card: Element, title: string): (Filter & { otherListings?: string }) | undefined {
  const anchor = card.querySelector('a[href*="/ref-"]');
  const link = anchor && !blocked(anchor) ? anchor : null;
  const labelled = clean(card.getAttribute('data-reference'), 55) || read(link, 55);
  const brand = titleBrand(title);
  if (!brand) return;
  if (labelled) {
    const supplied = clean(card.getAttribute('data-brand'), 55);
    if (supplied && norm(supplied) !== norm(brand)) return;
    return {
      brand,
      ref: labelled,
      otherListings: referenceUrl(
        card.ownerDocument,
        webUrl(link?.getAttribute('href'), card.ownerDocument),
        brand,
        labelled,
      ),
    };
  }
  const codes =
    title
      .replace(/[‐‑‒–—−]/g, '-')
      .replace(/\b(m?\d{5,6}[a-z]{0,4})\s*(?:[-._/]\s*|\s)(0\d{3})\b/gi, '$1-$2')
      .match(/\b[a-z\d]+(?:[./-][a-z\d]+)*\b/gi) ?? [];
  let result: Filter | undefined;
  for (const ref of codes) {
    if (!/\d/.test(ref)) continue;
    if (!manufacturerProduct(ref, brand) && !needsVariant(brand, ref)) continue;
    if (result && referenceKey(brand, ref) !== referenceKey(brand, result.ref)) return;
    result = { brand, ref };
  }
  return result;
}
function filterFor(doc: Document): Filter | undefined {
  const slug = doc.location.pathname.match(/\/ref-([\w.-]+)\.htm$/i)?.[1];
  if (!slug) return;
  const headline = read(doc.querySelector('h1'));
  const parts = headline.match(/^(.+?)\s+((?=[A-Z\d./_-]*\d)[A-Z\d./_-]{3,52})$/i);
  if (!parts || referenceKey(parts[1], slug) !== referenceKey(parts[1], parts[2])) return;
  return { brand: parts[1], ref: parts[2] };
}

// A reference-filtered results page often omits the reference from its cards.
// Never apply a filter to an explicitly conflicting item or promoted accessory.
function agrees(title: string, filter: Filter, listed?: Filter) {
  if (
    !norm(title).startsWith(norm(filter.brand)) ||
    /\b(?:replacement|parts only|for (?:a )?(?:rolex|tudor)|strap only|bracelet only)\b/i.test(title)
  )
    return false;
  const direct = matchWatch(title);
  const implied = matchWatch(filter.brand + ' ' + filter.ref);
  if (direct && implied && !direct.matches.some((w) => implied.matches.some((f) => f.ref === w.ref)))
    return false;
  const named = referenceKey(filter.brand, filter.ref);
  if (listed && referenceKey(listed.brand, listed.ref) !== named) return false;
  const modelNumbers =
    title.match(
      /\b(?:q?\d{7}|m?\d{5,6}[a-z]{0,4}(?:-\d{4})?|[a-z]{2,5}\d{3,7}[a-z]{0,2}\d?|\d{3}(?:\.\d{2}){4}\.\d{3})\b/gi,
    ) || [];
  for (const raw of modelNumbers) {
    const key = referenceKey(filter.brand, raw);
    if (
      key !== named &&
      !(named.endsWith('0001') && key === named.slice(0, -4)) &&
      !(
        direct?.kind === 'reference' &&
        catalogWatch(filter.brand, raw) === direct.matches[0] &&
        implied?.matches.includes(direct.matches[0])
      )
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
    const title = read(link, 225);
    if (!price || price.currency !== currency || !agrees(title, filter, cardReference(node, title)))
      continue;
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
  const listed = cardReference(card, title);
  const inScope = filter && agrees(title, filter, listed) ? filter : undefined;
  const direct = matchWatch(title);
  const inherited = inScope && !listed && direct?.kind !== 'reference';
  const image = el.closest('img') || card.querySelector('.listing-item-image img, img');
  // In Chrome the link's stretched pseudo-element can cover all five slides.
  // Anchor to the single photo region, not the small linked caption below it.
  return {
    target: card.querySelector('.listing-item-image') || image || card,
    title: clean(title, 135),
    text: title,
    kind: 'product',
    brand: listed?.brand ?? inScope?.brand,
    reference: listed?.ref ?? (inherited ? inScope.ref : undefined),
    otherListings: listed?.otherListings,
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
    referenceLink: string | undefined;
  for (const row of [...doc.querySelectorAll('.watch-data-sheet tr')].slice(0, 100)) {
    if (row.children.length !== 2 || blocked(row)) continue;
    const key = read(row.children[0], 48),
      cell = row.children[1];
    let value = read(cell, 140);
    if (/^(?:Reference(?: (?:no\.?|number))?|Ref\.(?: no\.?)?):?$/i.test(key)) {
      const link = [...cell.querySelectorAll('a[href*="/ref-"]')].find((el) => !blocked(el));
      reference = read(link) || value;
      if (/^(?:unknown|n\/?a|not (?:known|specified|available)|[—–-])$/i.test(reference)) reference = '';
      referenceLink = webUrl(link?.getAttribute('href'), doc);
      continue;
    } else if (/^Brand$/i.test(key)) brand = value;
    else if (/^Condition$/i.test(key)) value = read(cell.querySelector('button')) || value;
    else if (/^Scope of delivery$/i.test(key)) value = value.replace(/Learn more about.*/i, '').trim();
    if (!/^(Model|Reference number|Brand)$/i.test(key))
      addFact(facts, key, value, /^(Scope of delivery|Bracelet material|Location)$/i.test(key));
  }
  brand ||= titleBrand(title) ?? '';
  // On a localised page the label can change while the reference link
  // stays the same. Only accept a single visible, self-consistent link.
  if (!reference) {
    const links = [...doc.querySelectorAll('.watch-data-sheet a[href*="/ref-"]')].filter(
      (el) => !blocked(el),
    );
    if (links.length === 1) {
      const printed = read(links[0], 55);
      const href = webUrl(links[0].getAttribute('href'), doc);
      if (referenceUrl(doc, href, brand, printed)) {
        reference = printed;
        referenceLink = href;
      }
    }
  }
  const otherListings = referenceUrl(doc, referenceLink, brand, reference);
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
