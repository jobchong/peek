import { blocked, clean, field, imageUrl, PRIVATE, read, uniqueText, webUrl } from './dom';
import { addFact, ordered, readSpecs, type Facts } from './facts';
import { parsePrice, type Price } from './money';
import { chooseListing } from './schema';
import { HEADLINE, hiddenPhotoStory, linkedStory, storyEvidence } from './story';
import { chronoEvidence, isChrono, type AskingSample } from './chrono24';

export interface Evidence {
  target: Element;
  title: string;
  /** Local identity hints for matching, not the full page. */
  text: string;
  kind: 'product' | 'image' | 'video' | 'text' | 'article' | 'person' | 'place';
  brand?: string;
  reference?: string;
  description?: string;
  facts: Facts;
  price?: Price;
  image?: string;
  url?: string;
  structured?: boolean;
  selected?: boolean;
  fromFilter?: boolean;
  otherListings?: string;
  watch?: boolean;
  asking?: AskingSample;
}

const MEDIA =
  'img, video, canvas, [role="img"], svg[aria-label], [style*="background-image" i][style*="url(" i]';
const PRODUCT =
  '[itemtype*="/Product"], .product-card, .product-item, .product_pod, .product-tile, .card-product, .productCard, .productItem, .product, .product-grid-item, [data-product-card], [data-product-id], [data-testid="product-card"], [data-asin]:not([data-asin=""])';
const CARD =
  PRODUCT + ', article, [role="article"], .card, .listing, .item-card, [data-testid="listing-card"]';
const TITLE =
  'h1,h2,h3,h4,h5,[role="heading"],[itemprop~="name"],[data-product-title],.product-title,.product-name,.product-card__title,.card-title';
const PRICE =
  '[itemprop~="price"], [data-price], [data-sale-price], [class*="price" i], [data-testid*="price" i]';
const GALLERY =
  '[class*="gallery" i], [class*="product-main" i], .productMain, .productInformation, .product-detail, [data-product-detail], [itemprop~="image"], #landingImage, .infobox';
const NAV = 'nav, footer, [role="navigation"], [role="banner"], [role="menu"], [role="dialog"]';
const AMBIENT_SKIP =
  NAV +
  ', body > header, #masthead, .masthead, [data-testid="masthead"], [aria-label~="advertisement" i], [data-ad-slot], [data-testid="ad"], .ad-slot, .advertisement, img[role="presentation"][alt=""]';

export function storyFor(el: Element) {
  const excluded = PRODUCT + ', ' + NAV;
  if (!el.closest(excluded)) return linkedStory(el, PRICE) ?? hiddenPhotoStory(el, PRICE, excluded);
}

export function extractSelection(doc: Document = document): Evidence | null {
  const selection = doc.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed || doc.activeElement?.closest(PRIVATE))
    return null;
  const range = selection.getRangeAt(0);
  const common = range.commonAncestorContainer;
  const target = common.nodeType === 1 ? (common as Element) : common.parentElement;
  if (!target || blocked(target)) return null;
  if (common.nodeType === 1) {
    for (const privateNode of target.querySelectorAll(PRIVATE + ', [hidden], script, style')) {
      if (range.intersectsNode(privateNode)) return null;
    }
  }
  const text = clean(selection.toString(), 600);
  if (!text) return null;
  const url = webUrl(target.closest('a')?.getAttribute('href'), doc);
  return { target, title: clean(text, 135), text, kind: 'text', selected: true, facts: {}, url };
}

function assetLink(raw: string | undefined) {
  return raw && /\.(?:jpe?g|png|avif|webp|gif|svg)(?:$|[?#])/i.test(raw);
}

function label(el: Element | null): string {
  const value =
    clean(el?.getAttribute('alt')) ||
    clean(el?.getAttribute('aria-label')) ||
    clean(el?.getAttribute('title'));
  return /^(?:(?:(?:product|main|featured) )?(?:image|photo|picture|thumbnail|video)(?: \d+)?|(?:view|show|see|open|shop)(?: more| now| details| product| product details)?)$/i.test(
    value,
  )
    ? ''
    : value;
}

function heading(el: Element | null): string {
  if (!el) return '';
  const title = el.querySelector('a[title]')?.getAttribute('title');
  return clean(title) || field(el) || label(el);
}

function meta(doc: Document, ...names: string[]) {
  for (const name of names) {
    const node = doc.head?.querySelector(`meta[property="${name}" i], meta[name="${name}" i]`);
    const value = clean(node?.getAttribute('content'), 1024);
    if (value) return value;
  }
  return '';
}

function tag(el: Element, name: string): string {
  // Read only the small set of explicit item fields, never a full dataset.
  for (const prefix of ['data-', 'data-product-', 'data-item-', 'data-strap-group-', 'data-strap-']) {
    const val = el.getAttribute(prefix + name);
    if (val) return clean(val);
  }
  return '';
}

function localCard(el: Element, anchor: Element | null, container: Element | null) {
  if (el.matches(MEDIA) && tag(el, 'price')) return el;
  if (
    anchor &&
    anchor.closest('p, td, figcaption') &&
    !anchor.querySelector(MEDIA) &&
    !anchor.closest(PRODUCT)
  )
    return anchor;
  if (container && !container.querySelector('h1')) {
    if (container.matches('article, [role="article"]')) {
      if (container.querySelectorAll(MEDIA).length > 1) return el.closest('figure') || anchor || el;
      if (anchor && !container.matches(PRODUCT)) {
        const heading = container.querySelector(HEADLINE);
        const link = heading?.closest('a[href]') || heading?.querySelector('a[href]');
        if (link && link.getAttribute('href') !== anchor.getAttribute('href')) return anchor;
      }
    }
    return container;
  }
  const listItem = el.closest('li');
  if (listItem && listItem.querySelector(TITLE + ', ' + PRICE)) return listItem;
  if (!container) {
    // Many stores use hashed CSS classes or no class at all. Accept only a
    // bounded group containing one media element and its own label/price.
    let parent = el.parentElement;
    for (let i = 0; parent && i < 4; i++, parent = parent.parentElement) {
      if (
        parent.matches('main,body,html') ||
        parent.querySelector('h1') ||
        parent.querySelectorAll(MEDIA).length > 1
      )
        break;
      if (parent.querySelector(PRICE) && parent.querySelector(TITLE) && parent.querySelector(MEDIA))
        return parent;
    }
  }
  if (anchor && !anchor.querySelector('h1')) {
    const link = anchor.getAttribute('href');
    if (!assetLink(link || '') && link && !link.startsWith('#')) return anchor;
  }
  return null;
}

function cardContainer(el: Element) {
  // Product-tile and similar presentation classes can be on the image itself.
  return (el.matches(MEDIA) ? el.parentElement : el)?.closest(CARD) ?? null;
}

function microField(scope: Element, name: string): string {
  for (const node of scope.querySelectorAll(`[itemprop~="${name}"]`)) {
    const parent = node.closest(CARD);
    if (parent && parent !== scope && scope.contains(parent)) continue;
    // A nested Brand/Review often appears before the product's actual name.
    if (
      name === 'name' &&
      node.closest('[itemprop~="brand"],[itemprop~="review"],[itemprop~="additionalProperty"]')
    )
      continue;
    if (name === 'brand') {
      const nested = field(node.querySelector('[itemprop~="name"]'));
      if (nested) return nested;
    }
    const value = field(node);
    if (value) return value;
  }
  return '';
}

function readPrice(root: Element, iso: string, fallbackText: string): Price | undefined {
  const candidates = Array.prototype.slice.call(root.querySelectorAll(PRICE), 0, 45) as Element[];
  if (root.matches(PRICE)) candidates.unshift(root);
  const current =
    '[data-sale-price], [class*="current-price" i], [class*="sale-price" i], [class*="price--sale" i], [class*="price-current" i]';
  candidates.sort((a, b) => Number(b.matches(current)) - Number(a.matches(current)));
  for (const node of candidates) {
    const outer = node.closest(CARD);
    if (outer && outer !== root && root.contains(outer)) continue;
    if (
      node.closest(
        's,del,strike,[class*="original" i],[class*="compare-at" i],[class*="old-price" i],[class*="price-old" i],[class*="list-price" i],[class*="installment" i]',
      ) ||
      blocked(node)
    )
      continue;
    const dataPrice = node.getAttribute('data-sale-price') || node.getAttribute('data-price');
    const raw = field(node, 150);
    const price =
      parsePrice(raw, iso, node.matches('[itemprop~="price"]')) || parsePrice(dataPrice, iso, true);
    if (price) return price;
  }
  return !candidates.length ? parsePrice(fallbackText, iso) : undefined;
}

function slug(url: string | undefined): string {
  if (!url) return '';
  const parts = new URL(url).pathname.split('/').filter(Boolean);
  try {
    const last = clean(
      decodeURIComponent(parts.at(-1) || '').replace(/\.(?:html?|aspx|php)$/i, ''),
      110,
    );
    return /\d/.test(last) && !/^[\da-f-]{20,}$/i.test(last) ? last.replace(/_/g, ' ') : '';
  } catch {
    return '';
  }
}

function pageHeading(doc: Document): Element | null {
  return (
    doc.querySelector('main h1, [role="main"] h1, h1[itemprop~="name"], #productTitle') ||
    doc.querySelector('h1')
  );
}

// Only let page-level JSON-LD or Open Graph fill in an unidentified image
// when there is evidence that it is the page's subject. Related cards and
// links are matched against their own URLs and names instead.
function principalMedia(
  media: Element,
  title: string,
  alt: string,
  image: string | undefined,
  openGraphImage: string | undefined,
): boolean {
  const doc = media.ownerDocument;
  if (image && image === openGraphImage) return true;
  if (media.closest('aside')) return false;
  const name = title.toLowerCase();
  if (name && alt.toLowerCase().includes(name)) return true;
  if (
    image &&
    name.length >= 5 &&
    /\d/.test(name) &&
    new URL(image).pathname.toLowerCase().includes(name)
  )
    return true;
  const generic = !alt || /^(?:front|side|rear|back|detail|main|close[- ]?up)(?: view)?$/i.test(alt);
  if (title && !generic) return false;
  if (
    !title &&
    !openGraphImage &&
    !doc.querySelector(
      'script[type="application/ld+json" i],meta[property="product:price:amount" i],meta[property="og:type" i][content="product" i]',
    )
  )
    return false;
  const main = media.closest('main,[role="main"]');
  return (main || doc).querySelectorAll('img,video').length === 1;
}

function priceNearTitle(heading: Element | null, iso: string) {
  const next = heading?.nextElementSibling;
  if (!next || !next.matches('p, span, strong, div') || next.children.length > 1 || blocked(next))
    return;
  const raw = read(next, 80).replace(/^price\s*[:：]?\s*/i, '');
  const price = parsePrice(raw, iso);
  return price?.raw === raw ? price : undefined;
}

/** Synchronous, bounded reads. Does not inspect cookies, form values, page JS or network state. */
export function extractTarget(el: Element): Evidence | null {
  const doc = el.ownerDocument;
  if (blocked(el)) {
    // The one exception: a photo whose hidden link repeats a visible headline.
    const photo = el.closest(MEDIA) || el.closest('a[aria-hidden="true"]')?.querySelector(MEDIA);
    const story = photo && storyFor(photo);
    return (story && storyEvidence(story, photo)) || null;
  }
  const selected = extractSelection(doc);
  if (selected && doc.getSelection()?.getRangeAt(0).intersectsNode(el)) return selected;
  if (isChrono(doc)) {
    if (el.closest('c24-sales-monitor-preview-app,.sales-monitor-preview-app')) return null;
    const listing = chronoEvidence(el);
    if (listing) return listing;
  }
  if (
    el.matches('body, html, head, form') ||
    (el.matches('button, [role="button"]') && !el.querySelector(MEDIA))
  )
    return null;

  const media =
    el.closest(MEDIA) ||
    (el.matches('a, picture, figure, button, [role="button"], ' + CARD)
      ? el.querySelector(MEDIA)
      : null);
  const anchor = el.closest('a[href]');
  if (media || el.closest(HEADLINE)) {
    const story = storyFor(media || el);
    const evidence = story && storyEvidence(story, media || el);
    if (evidence) return evidence;
  }
  const image = imageUrl(media);
  const container = cardContainer(el);
  const card = localCard(el, anchor, container);
  const cardLink = card?.querySelector('h2 a[href], h3 a[href], [itemprop="url"], a[href]');
  const link = webUrl((anchor || cardLink)?.getAttribute('href') || (card && tag(card, 'url')), doc);
  const cardText = card ? read(card, 340) : '';
  const headingNode = pageHeading(doc);
  const h1 = heading(headingNode);
  const alt = label(media);
  const caption = read(el.closest('figure')?.querySelector('figcaption'));
  const ownTitle = el.matches(TITLE) ? heading(el) : '';
  const localTitle =
    heading(card?.querySelector(TITLE) ?? null) ||
    ownTitle ||
    label(anchor) ||
    caption ||
    alt ||
    label(el) ||
    (anchor ? read(anchor) : '');
  const ogImage = webUrl(meta(doc, 'og:image', 'twitter:image'), doc);
  const pageTitle = clean(meta(doc, 'og:title', 'twitter:title') || doc.title);
  const primary =
    !card &&
    !el.closest(NAV) &&
    (el === headingNode ||
      headingNode?.contains(el) ||
      !!el.closest(GALLERY + ', [itemtype*="/Product"]') ||
      !!(media && principalMedia(media, h1, alt, image, ogImage)));
  const root = card || (primary ? container || el.closest('main, [role="main"]') || doc.body : el);
  const scope = card || el.closest('[itemtype*="/Product"]') || root;
  const prop = (name: string) => microField(scope, name);

  const micro = !!scope.matches('[itemtype*="/Product"]');
  const reference =
    prop('mpn') ||
    prop('sku') ||
    prop('model') ||
    tag(scope, 'sku') ||
    tag(scope, 'reference') ||
    tag(scope, 'productreference') ||
    (primary ? meta(doc, 'product:retailer_item_id', 'product:mpn') : '');
  const brand = prop('brand') || tag(scope, 'brand') || (primary ? meta(doc, 'product:brand') : '');
  const title =
    (micro && prop('name')) ||
    (card && tag(card, 'name')) ||
    (primary ? h1 || pageTitle : '') ||
    localTitle;
  const current = primary ? webUrl(doc.URL, doc) : undefined;
  const url = assetLink(link) ? undefined : link;
  const hints = [title, localTitle, reference, alt, caption, cardText, slug(url || current)];
  const hint = uniqueText(hints);
  const listing = chooseListing(doc, { title, text: hint, image, reference, url, primary, heading: h1 });
  const currency =
    prop('priceCurrency') ||
    tag(scope, 'currency') ||
    tag(scope, 'price-currency') ||
    (primary ? meta(doc, 'product:price:currency', 'og:price:currency', 'price_currency') : '') ||
    listing?.price?.currency ||
    '';
  const metaPrice = primary
    ? parsePrice(meta(doc, 'product:price:amount', 'og:price:amount'), currency, true)
    : undefined;
  const price =
    readPrice(scope, currency, cardText) ||
    (primary ? priceNearTitle(headingNode, currency) : undefined) ||
    parsePrice(tag(scope, 'price'), currency, true) ||
    listing?.price ||
    metaPrice;
  const product = !!(
    price ||
    micro ||
    listing?.kind === 'product' ||
    scope.matches(PRODUCT) ||
    (primary && /product/i.test(meta(doc, 'og:type')))
  );
  const facts: Facts = { ...listing?.facts };
  if (product || card || primary) Object.assign(facts, readSpecs(root, CARD));
  if (micro || card) {
    for (const name of ['color', 'material', 'width', 'height', 'size', 'weight'])
      addFact(facts, name, (micro && prop(name)) || tag(scope, name));
  }

  const kind =
    media?.localName === 'video'
      ? 'video'
      : product
        ? 'product'
        : listing?.kind || (media ? 'image' : 'text');
  const description =
    listing?.description ||
    prop('description') ||
    (primary ? clean(meta(doc, 'og:description', 'description'), 320) : '');
  const direct = !media && !card && !primary ? read(el, 300) : '';
  const name = listing?.title || title || direct || cardText;
  if (!name && !media) return null;
  const id = reference || listing?.reference || facts.Reference;
  const maker = brand || listing?.brand;
  const text = uniqueText([
    name,
    maker,
    id,
    facts.Manufacturer,
    facts.Reference,
    ...(listing?.ids || []),
    ...hints,
    primary ? pageTitle : '',
  ]);
  return {
    target: media || el,
    title: clean(name, 135) || (kind === 'video' ? 'Video' : 'Image'),
    text,
    kind,
    brand: maker || undefined,
    reference: id || undefined,
    facts: ordered(facts),
    price,
    description: description || undefined,
    image: image || listing?.image || (primary ? ogImage : undefined),
    url: url || listing?.url || current,
    structured: !!(listing || micro || metaPrice) || undefined,
  };
}

/** Ambient mode only needs lightweight candidate elements; inspect on demand. */
export function findTargets(root: Document = document): Element[] {
  const chrono = isChrono(root);
  const candidates = root.querySelectorAll(
    MEDIA + ', h1, ' + PRODUCT + (chrono ? ', .listing-item-image' : ''),
  );

  const result: Element[] = [];
  for (const el of candidates) {
    if (result.length === 240) break;
    if (el.closest(AMBIENT_SKIP) || (blocked(el) && !(el.matches(MEDIA) && storyFor(el)))) continue;
    if (chrono && el.closest('article.listing-item,article.wt-listing-item')) {
      if (el.matches('.listing-item-image')) result.push(el);
      continue;
    }
    if (el.matches(MEDIA)) {
      const width = Number(el.getAttribute('width'));
      const height = Number(el.getAttribute('height'));
      if ((width > 0 && width < 64) || (height > 0 && height < 48)) continue;
      if (/^(?:logo|avatar|icon|loading|placeholder)\b/i.test(label(el))) continue;
    } else if (el.querySelector(MEDIA) || (el.localName !== 'h1' && !el.querySelector(TITLE))) continue;
    result.push(el);
  }
  return result;
}
