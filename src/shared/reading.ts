import { catalogReference, catalogWatch, matchWatch, titleBrand, type Watch } from '../catalog';
import { manufacturerProduct, needsVariant } from '../catalog/manufacturers';
import { offlineQuotes, type LiveWatch } from '../market';
import type { Evidence } from '../extract';
import type { Guess, Item, Reading, Source, Topic } from './types';
import { cleanSpecs, compact, hostname, norm, pageLink, safeLink } from './utils';

const categories: [string, RegExp][] = [
  [
    'Watch',
    /\b(watches|watch|wristwatch|case diameter|case thickness|lug to lug|lug width|power reserve|horology|chronograph|tudor|seiko|omega speedmaster|rolex|audemars piguet|patek philippe|hublot|jaeger[- ]lecoultre|tissot|nomos|g-shock)\b/i,
  ],
  [
    'Camera',
    /\b(camera|aperture|focal length|image sensor|mirrorless|DSLR|leica|fuji(film)?|nikon|canon eos)\b/i,
  ],
  ['Shoe', /\b(footwear|sneakers?|shoes?|trainers?|air jordan|air max)\b/i],
  ['Car', /\b(engine|horsepower|sedan|wheelbase|coupe|sport utility|suv|hatchback|porsche|ferrari)\b/i],
  ['Wine', /\b(wine|vintage year|vineyard|winery|cabernet sauvignon|pinot noir|riesling)\b/i],
  ['Book', /\b(ISBN|paperback|hardcover|e-book|author)\b/i],
  [
    'Electronics',
    /\b(laptop|smartphone|monitor|processor|graphics card|smartwatch|headphones|macbook|iPhone)\b/i,
  ],
];
const labels = {
  product: 'Product',
  person: 'Person',
  place: 'Place',
  image: 'Image',
  video: 'Video',
  article: 'Article',
  text: 'Text',
};
const sequence = [
  'Diameter',
  'Case width',
  'Width',
  'Thickness',
  'Lug to lug',
  'Movement',
  'Water resistance',
  'Power reserve',
  'Lug width',
  'Case material',
  'Crystal',
];
export function orderSpecs(input: Record<string, string>): Record<string, string> {
  const rank = (key: string) => (sequence.includes(key) ? sequence.indexOf(key) : sequence.length);
  return Object.fromEntries(Object.entries(input).sort(([a], [b]) => rank(a) - rank(b)));
}

// Only promote links from the bundled manufacturer index or attributed
// catalog entries. A seller cannot supply the destination of this link.
export function manufacturerSource(item: Item): Source | undefined {
  const { ref, brand } = item;
  if (!ref || !brand || item.category !== 'Watch') return;
  if (item.confidence === 'page' && needsVariant(brand, ref)) return;
  const product = manufacturerProduct(ref, brand);
  if (product) return { label: product.brand, url: product.url };
  const watch = catalogWatch(brand, ref);
  return watch?.sources.find(
    (s) =>
      s.label === watch.brand ||
      s.label === watch.brand + ' USA' ||
      s.label.startsWith(watch.brand + ' · '),
  );
}
export function watchItem(w: Watch, confidence: Item['confidence'], original?: Item): Item {
  return {
    id: 'watch:' + norm(w.brand) + ':' + norm(w.ref),
    category: 'Watch',
    title: w.name,
    brand: w.brand,
    ref: w.ref,
    confidence,
    specs: orderSpecs(
      cleanSpecs({
        ...w.specs,
        ...Object.fromEntries(
          Object.entries(original?.specs ?? {}).filter(
            ([key]) =>
              [
                'Year',
                'Condition',
                'Scope of delivery',
                'Location',
                'Bracelet material',
                'Case material',
                'Crystal',
                'Dial',
              ].includes(key) && !(key in w.specs),
          ),
        ),
      }),
    ),
    sources: w.sources,
    url: original?.url,
    price: original?.price,
  };
}
export function watchReading(
  w: Watch,
  original?: Reading,
  confidence: Item['confidence'] = 'selected',
): Reading {
  const catalog = catalogWatch(w.brand, w.ref);
  return {
    item: watchItem(w, confidence, original?.item),
    choices: [],
    watchLike: true,
    isMedia: original?.isMedia ?? false,
    quotes: catalog ? offlineQuotes(catalog.ref) : [],
    asking: original?.asking,
    fromFilter: original?.fromFilter,
    otherListings: original?.otherListings,
  };
}

export function readEvidence(e: Evidence, currentUrl: string): Reading {
  const facts = cleanSpecs(e.facts);
  const title = compact(e.title, 150) || labels[e.kind];
  const summary = compact(e.description, 420);
  const description = summary && norm(summary) !== norm(title) ? summary : undefined;
  const isMedia =
    ['image', 'video'].includes(e.kind) ||
    (e.kind !== 'article' && Boolean(e.image)) ||
    e.target.matches('img,video,canvas,picture,svg,[role=img]');

  // A headline can name an exact watch or quote its price without being a listing.
  if (e.kind === 'article') {
    const url = pageLink(e.url);
    return {
      item: {
        id: 'article:' + (url || hostname(currentUrl) + '/' + norm(title)).slice(0, 320),
        category: labels.article,
        title,
        confidence: 'page',
        url,
        description,
        specs: facts,
        sources: [],
      },
      choices: [],
      watchLike: false,
      isMedia,
      quotes: [],
    };
  }
  const localText = [e.brand, title, e.reference, e.text].filter(Boolean).join(' ').slice(0, 4000);
  const suppliedBrand = compact(e.brand, 55) || (e.watch ? titleBrand(title) : undefined);
  const product =
    suppliedBrand || e.selected
      ? manufacturerProduct(e.reference || (e.selected ? title : ''), suppliedBrand)
      : undefined;
  const brand = suppliedBrand || product?.brand;
  const ref = compact(e.reference, 75) || product?.ref;
  const listed =
    ref && (e.watch || product || (brand && catalogReference(ref))) ? { brand, ref } : undefined;
  const incomplete = needsVariant(brand, ref);
  const watch = incomplete ? null : matchWatch(localText, listed);
  const category =
    e.watch || product || incomplete
      ? 'Watch'
      : (categories.find(([, pattern]) =>
          pattern.test([e.brand, title, Object.keys(facts).join(' ')].join(' ')),
        )?.[0] ?? labels[e.kind]);
  const url = pageLink(e.url) || pageLink(currentUrl);
  const identity =
    brand && ref
      ? norm(brand) + '/' + norm(ref)
      : hostname(url) + '/' + norm(title) + '/' + norm(ref || '');
  const item: Item = {
    id: 'page:' + identity.slice(0, 320),
    category,
    title,
    confidence: 'page',
    url,
    brand,
    ref,
    description,
    specs: orderSpecs(facts),
    sources: product ? [{ label: product.brand, url: product.url }] : [],
    price: e.price,
  };
  const reading: Reading = {
    item,
    choices: [],
    asking: e.asking,
    fromFilter: e.fromFilter,
    needsVariant: incomplete,
    otherListings: e.otherListings,
    watchLike: category === 'Watch' || !!watch,
    isMedia,
    quotes: [],
  };
  if (watch?.kind === 'ambiguous') reading.choices = watch.matches;
  else if (watch?.matches[0]) {
    const result = watchReading(watch.matches[0], reading, e.fromFilter ? 'suggestion' : watch.kind);
    if (listed) result.item.ref = ref;
    return result;
  }
  return reading;
}

export function liveReading(live: LiveWatch, prev?: Reading): Reading | undefined {
  if (!live.brand || !live.name || !live.ref || !live.source || !safeLink(live.source.url)) return;
  const watch = catalogWatch(live.brand, live.ref);
  const model = watch ?? {
    name: compact(live.name, 130),
    ref: compact(live.ref, 65),
    brand: compact(live.brand, 60),
    sources: [],
    specs: live.specs,
  };
  const confidence = prev?.fromFilter ? 'suggestion' : prev?.item.ref ? 'reference' : 'selected';
  const reading = watchReading(model, prev, confidence);
  if (prev?.item.ref) reading.item.ref = prev.item.ref;
  const maker = !watch && manufacturerSource(reading.item);
  reading.item.sources = [...model.sources, ...(maker ? [maker] : []), live.source];
  reading.quotes.push(...live.quotes);
  return reading;
}

export function topicReading(topic: Topic, facts: Record<string, string>): Reading {
  const sources = [
    { label: 'Wikipedia contributors · excerpt', url: topic.url },
    { label: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  ];
  if (topic.wikidata)
    sources.push({ label: 'Wikidata', url: 'https://www.wikidata.org/wiki/' + topic.wikidata });
  return {
    item: {
      id: 'topic:' + topic.id,
      title: topic.title,
      category: 'Topic',
      confidence: 'topic',
      description: topic.summary || topic.description,
      specs: cleanSpecs(facts),
      sources,
    },
    choices: [],
    quotes: [],
    watchLike: false,
    isMedia: false,
  };
}

export function visualReading(result: Guess, previous: Reading): Reading {
  const match = matchWatch([result.title, result.query].join(' '));
  const watchLike = !!match || categories[0][1].test(result.title + ' ' + result.query);
  // A visual model can suggest a match. It cannot verify a precise reference or price.
  return {
    item: {
      id: 'visual:' + norm(result.title),
      title: result.title,
      description: result.description,
      category: watchLike ? 'Watch' : 'Visual guess',
      confidence: 'visual',
      specs: {},
      url: previous.item.url,
      sources: [],
    },
    choices: match?.matches || [],
    watchLike,
    isMedia: true,
    quotes: [],
  };
}
