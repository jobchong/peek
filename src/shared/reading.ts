import { matchWatch, type Watch } from '../catalog';
import { offlineQuotes, type LiveWatch } from '../market';
import type { Evidence } from '../extract';
import type { Guess, Item, Reading, Topic } from './types';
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
  return {
    item: watchItem(w, confidence, original?.item),
    choices: [],
    watchLike: true,
    isMedia: original?.isMedia ?? false,
    quotes: offlineQuotes(w.ref),
    asking: original?.asking,
    fromFilter: original?.fromFilter,
    otherListings: original?.otherListings,
  };
}

export function readEvidence(e: Evidence, currentUrl: string): Reading {
  const facts = cleanSpecs(e.facts);
  const title = compact(e.title, 150) || labels[e.kind];
  const localText = [e.brand, title, e.reference, e.text].filter(Boolean).join(' ').slice(0, 4000);
  const watch = matchWatch(localText);
  const category = e.watch
    ? 'Watch'
    : (categories.find(([, pattern]) =>
        pattern.test([e.brand, title, Object.keys(facts).join(' ')].join(' ')),
      )?.[0] ?? labels[e.kind]);
  const url = pageLink(e.url) || pageLink(currentUrl);
  const brand = compact(e.brand, 55) || undefined,
    ref = compact(e.reference, 75) || undefined;
  const description = compact(e.description, 420);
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
    description: description && norm(description) !== norm(title) ? description : undefined,
    specs: orderSpecs(facts),
    sources: [],
    price: e.price,
  };
  const reading: Reading = {
    item,
    choices: [],
    asking: e.asking,
    fromFilter: e.fromFilter,
    otherListings: e.otherListings,
    watchLike: category === 'Watch' || !!watch,
    isMedia:
      ['image', 'video'].includes(e.kind) ||
      Boolean(e.image) ||
      !!e.target.matches('img,video,canvas,picture,svg,[role=img]'),
    quotes: [],
  };
  if (watch?.kind === 'ambiguous') reading.choices = watch.matches;
  else if (watch?.matches[0])
    return watchReading(watch.matches[0], reading, e.fromFilter ? 'suggestion' : watch.kind);
  return reading;
}

export function liveReading(live: LiveWatch, prev?: Reading): Reading | undefined {
  if (!live.brand || !live.name || !live.ref || !live.source || !safeLink(live.source.url)) return;
  const match = matchWatch(live.brand + ' ' + live.ref);
  if (match?.kind === 'reference' && match.matches[0]) {
    const r = watchReading(match.matches[0], prev);
    r.quotes.push(...live.quotes);
    r.item.sources = [...r.item.sources, live.source];
    return r;
  }
  return {
    item: watchItem(
      {
        name: compact(live.name, 130),
        ref: compact(live.ref, 65),
        brand: compact(live.brand, 60),
        sources: [live.source],
        specs: live.specs,
      },
      'selected',
      prev?.item,
    ),
    watchLike: true,
    isMedia: prev?.isMedia ?? false,
    choices: [],
    quotes: live.quotes,
    asking: prev?.asking,
    otherListings: prev?.otherListings,
  };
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
