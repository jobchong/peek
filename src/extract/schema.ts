import type { Evidence } from './index';
import { clean, webUrl } from './dom';
import { addFact, type Facts } from './facts';
import { parsePrice } from './money';

type Json = Record<string, unknown>;
type Listing = Omit<Evidence, 'target' | 'text'> & { ids: string[]; images: string[]; variant: boolean };

const asObject = (v: unknown): Json =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {};
const many = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, 150) : v == null ? [] : [v]);
const str = (v: unknown, max = 150): string =>
  typeof v === 'number' || typeof v === 'string' ? clean(String(v), max) : '';

function kindOf(o: Json): Evidence['kind'] | undefined {
  for (const type of many(o['@type'])) {
    const label = str(type).split('/').pop();
    switch (label) {
      case 'Product':
      case 'ProductModel':
      case 'IndividualProduct':
      case 'ProductGroup':
      case 'Vehicle':
      case 'Car':
      case 'Book':
        return 'product';
      case 'VideoObject':
      case 'Movie':
        return 'video';
      case 'Person':
        return 'person';
      case 'TouristAttraction':
      case 'Place':
      case 'Restaurant':
      case 'LandmarksOrHistoricalBuildings':
        return 'place';
      case 'Article':
      case 'NewsArticle':
      case 'BlogPosting':
      case 'TechArticle':
        return 'article';
    }
  }
}

const unitCodes: Record<string, string> = {
  MMT: 'mm',
  CMT: 'cm',
  INH: 'in',
  GRM: 'g',
  KGM: 'kg',
  MTR: 'm',
  HUR: 'h',
  LBR: 'lb',
};
function quantity(entry: unknown): string {
  const o = asObject(entry);
  const unit = str(o.unitText) || unitCodes[str(o.unitCode)];
  const value = str(entry) || str(o.value) || str(o.name);
  return value && typeof unit === 'string' && /^[\d.,]+$/.test(value) ? value + ' ' + unit : value;
}

function schemaFacts(o: Json): Facts {
  const facts: Facts = {};
  for (const key of [
    'width',
    'height',
    'depth',
    'weight',
    'color',
    'size',
    'material',
    'manufacturer',
    'author',
  ]) {
    addFact(facts, key, quantity(o[key]));
  }
  for (const [key, label] of Object.entries({
    countryOfOrigin: 'Country',
    isbn: 'ISBN',
    vehicleModelDate: 'Year',
    fuelType: 'Fuel',
    genre: 'Genre',
    director: 'Director',
    jobTitle: 'Occupation',
    nationality: 'Nationality',
  })) {
    addFact(facts, label, many(o[key]).map(quantity).filter(Boolean).join(', '), true);
  }
  for (const item of many(o.additionalProperty)) {
    const prop = asObject(item);
    addFact(facts, str(prop.name) || str(prop.propertyID), quantity(prop), true);
  }
  const rating = asObject(o.aggregateRating);
  if (rating.ratingValue) {
    const score = str(rating.ratingValue);
    const max = str(rating.bestRating);
    addFact(facts, 'Rating', score + (max ? ' / ' + max : ''), true);
  }
  if (o.datePublished) addFact(facts, 'Published', str(o.datePublished).slice(0, 10));
  return facts;
}

function decode(doc: Document, scripts: string[]): Listing[] {
  const objects: Json[] = [];
  // Traverse only Schema.org relationships that can denote the object itself.
  // For example an article's author isn't the subject of every image in it.
  function walk(value: unknown, depth: number, parent?: Json) {
    if (!value || depth > 7 || objects.length >= 300) return;
    for (const item of many(value)) {
      if (objects.length >= 300) return;
      const node = asObject(item);
      if (parent && kindOf(node) === 'product') {
        const { name, brand, description, additionalProperty, material } = parent;
        objects.push({
          name,
          brand,
          description,
          additionalProperty,
          material,
          ...node,
          isVariantOf: true,
        });
      } else objects.push(node);
      for (const key of ['@graph', 'mainEntity', 'itemListElement', 'item', 'hasVariant']) {
        walk(node[key], depth + 1, key === 'hasVariant' ? node : undefined);
      }
    }
  }

  for (const script of scripts) {
    try {
      walk(JSON.parse(script), 0);
    } catch {
      // Malformed site metadata is common. Other scripts can still be useful.
    }
  }
  const byId = new Map<string, Json>();
  for (const item of objects) {
    if (item['@id'] && item['@type']) byId.set(str(item['@id'], 2048), item);
  }
  const ref = (value: unknown) => {
    const obj = asObject(value);
    return byId.get(str(obj['@id'], 2048)) ?? obj;
  };
  const link = (value: unknown) => webUrl(str(value, 2048), doc);
  const listings: Listing[] = [];
  for (const entity of objects) {
    const kind = kindOf(entity);
    if (!kind) continue;
    const title = str(entity.name) || str(entity.headline);
    const ids = [str(entity.mpn), str(entity.sku), quantity(entity.model), str(entity.productID)].filter(
      (id) => id && id.length < 90,
    );
    if (!title && !ids.length) continue;
    const facts = schemaFacts(entity);
    const offers = many(entity.offers).map(ref);
    const offer =
      (offers.length === 1 ? offers[0] : offers.find((item) => link(item.url) === doc.URL)) ?? {};
    const sale = asObject(offer.priceSpecification);
    const iso = str(offer.priceCurrency) || str(sale.priceCurrency);
    const price = parsePrice(str(offer.price) || str(sale.price), iso, true);
    const code = (field: unknown) => str(field).split('/').at(-1) ?? '';
    const availability = code(offer.availability);
    if (
      /^(InStock|OutOfStock|PreOrder|BackOrder|SoldOut|Discontinued|LimitedAvailability)$/.test(
        availability,
      )
    ) {
      addFact(facts, 'Availability', availability.replace(/([a-z])([A-Z])/g, '$1 $2'), true);
    }
    const condition = code(offer.itemCondition || entity.itemCondition).replace(/Condition$/, '');
    if (/^(New|Used|Refurbished|Damaged)$/.test(condition)) addFact(facts, 'Condition', condition);
    if (!price && offer.lowPrice != null && offer.highPrice != null) {
      addFact(
        facts,
        'Price range',
        clean(iso + ' ' + str(offer.lowPrice) + ' – ' + str(offer.highPrice)),
        true,
      );
    }
    const brand = str(entity.brand) || str(ref(entity.brand).name);
    const images = many(entity.image ?? entity.thumbnailUrl)
      .map((item) => link(item) || link(ref(item).url) || link(ref(item).contentUrl))
      .filter((v): v is string => !!v);
    const description = clean(str(entity.description, 500).replace(/<[^>]*>/g, ' '), 320);
    listings.push({
      kind,
      title,
      brand,
      ids,
      reference: ids[0],
      facts,
      price,
      images,
      image: images[0],
      description,
      url: link(entity.url) || link(offer.url),
      structured: true,
      variant: !!entity.isVariantOf,
    });
  }
  return listings;
}

// Cache by the actual script strings AND URL. Some storefronts replace their
// JSON-LD in place; retaining the previous variant's offer would be misleading.
const cache = new WeakMap<Document, { url: string; scripts: string[]; items: Listing[] }>();
function listings(doc: Document) {
  const scripts: string[] = [];
  let budget = 900_000;
  for (const script of [...doc.querySelectorAll('script[type="application/ld+json" i]')].slice(0, 32)) {
    const text = script.textContent || '';
    if (text.length > budget) continue;
    scripts.push(text);
    budget -= text.length;
  }
  const cached = cache.get(doc);
  if (
    cached?.url === doc.URL &&
    cached.scripts.length === scripts.length &&
    scripts.every((v, i) => v === cached.scripts[i])
  ) {
    return cached.items;
  }
  const items = decode(doc, scripts);
  cache.set(doc, { url: doc.URL, scripts, items });
  return items;
}

const compact = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function address(raw: string, image = false) {
  const url = new URL(raw);
  // Resize parameters vary between the thumbnail and full-size image. Keep
  // identity parameters such as ?id= because many CDNs share one endpoint.
  const path = url.origin + url.pathname.replace(/\/$/, '');
  for (const key of [...url.searchParams.keys()]) {
    if (
      /^(?:utm_|gclid|fbclid)/.test(key) ||
      (image && /^(?:w|h|mw|mh|sw|sh|q|width|height|quality|fit|crop|format|resize)$/i.test(key))
    )
      url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return path + url.search;
}

function conflicts(a: string, b: string): boolean {
  const current = new URL(a);
  const candidate = new URL(b);
  if (current.origin !== candidate.origin) return false;
  return ['variant', 'variantId', 'sku', 'color', 'size', 'style'].some(
    (key) =>
      current.searchParams.has(key) &&
      candidate.searchParams.has(key) &&
      current.searchParams.get(key) !== candidate.searchParams.get(key),
  );
}

interface Hint {
  title: string;
  text: string;
  reference?: string;
  image?: string;
  url?: string;
  primary: boolean;
  heading?: string;
}
export function chooseListing(doc: Document, hint: Hint): Listing | undefined {
  const items = listings(doc);
  const title = compact(hint.title);
  const text = compact(hint.text);
  const tokens = new Set(hint.text.split(/[\s/·]+/).map(compact));
  const localId = compact(hint.reference || '');
  const link = hint.url || (hint.primary && webUrl(doc.URL, doc));
  const products = items.filter((i) => i.kind === 'product' && !i.variant);
  let best: Listing | undefined;
  let bestScore = 0;
  for (const candidate of items) {
    const ids = candidate.ids.map(compact).filter(Boolean);
    const name = compact(candidate.title);
    const idHit = ids.some((id) => id === localId || (id.length > 4 && tokens.has(id)));
    if (localId && ids.length && !ids.includes(localId)) continue;

    const urlHit = link && candidate.url && address(link) === address(candidate.url);
    if (!urlHit && link && candidate.url && conflicts(link, candidate.url)) continue;
    if (!hint.primary && link && candidate.url && !urlHit && !idHit) continue;
    const imageHit =
      hint.image && candidate.images.some((img) => address(img, true) === address(hint.image!, true));
    const nameHit =
      name.length >= 3 &&
      (name === title ||
        (name.length >= 6 && (title.includes(name) || text.includes(name))) ||
        (title.length >= 5 && name.includes(title)));
    // Variant collections often repeat names and images. A shared label alone
    // never identifies the current size, finish or color.
    if (candidate.variant && !urlHit && !idHit && !imageHit) continue;
    if (!idHit && !urlHit && !imageHit) {
      if (!hint.primary && (name !== title || !nameHit)) continue;
      if (
        hint.primary &&
        hint.heading &&
        name &&
        title !== name &&
        !nameHit &&
        candidate.kind === 'product'
      )
        continue;
    }

    let score = (idHit ? 24 : 0) + (urlHit ? 16 : 0) + (imageHit ? 12 : 0) + (nameHit ? 5 : 0);
    if (
      hint.primary &&
      !candidate.variant &&
      (items.length === 1 || (candidate.kind === 'product' && products.length === 1))
    )
      score++;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    } else if (
      score === bestScore &&
      best &&
      (best.reference !== candidate.reference || best.price?.amount !== candidate.price?.amount)
    ) {
      best = undefined;
    }
  }
  return best;
}
