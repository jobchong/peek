import { rolexVariants } from '../catalog/rolex';
import { nearWord, ranked, searchScore, watchQuery } from '../shared/search';
import { brandKey, referenceKey } from '../shared/utils';
import type { Quote } from './index';

// https://docs.dials.co/api/terms — link each result to the model page and
// never load Dials images. Requests only run after the extension's opt-in.
const API = 'https://api.dials.co/v1/';
export const liveCurrencies = ['USD', 'EUR', 'GBP', 'CHF', 'JPY', 'HKD', 'SGD', 'AUD', 'CAD'];

export interface WatchSearchResult {
  id: string;
  brand: string;
  name: string;
  ref: string;
  url: string;
  listingCount?: number;
}

export interface LiveWatch {
  quotes: Quote[];
  specs: Record<string, string>;
  source?: { label: string; url: string };
  ref?: string;
  brand?: string;
  name?: string;
}

interface Model extends WatchSearchResult {
  slug: string;
  brandSlug: string;
}

type Data = Record<string, unknown>;
const object = (value: unknown): value is Data =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown) =>
  typeof value === 'string' && !/[<>\u0000-\u001f\u007f]/.test(value) ? value.trim() : '';
const slug = (value: unknown) => (/^[a-z0-9][a-z0-9-]{0,159}$/.test(text(value)) ? text(value) : '');
const validModelId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-z0-9_-]{1,100}$/i.test(id);
const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1_000_000_000;

async function get(path: string, params: Record<string, string>, signal: AbortSignal): Promise<Data> {
  const url = new URL(path, API);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal,
  });
  if (!response.ok) throw new Error('Dials request failed (' + response.status + ')');
  const payload: unknown = await response.json();
  if (!object(payload)) throw new Error('Invalid Dials response');
  return payload;
}

function rows(payload: Data): Data[] {
  if (!Array.isArray(payload.data)) throw new Error('Invalid Dials collection');
  return payload.data.filter(object);
}

function readModel(data: Data): Model | null {
  if (!object(data.brand) || !object(data.series)) return null;
  const brand = text(data.brand.name);
  const brandSlug = slug(data.brand.slug);
  const series = slug(data.series.slug);
  const id = text(data.id);
  const name = text(data.name);
  const ref = text(data.referenceNumber);
  const modelSlug = slug(data.slug);
  if (!(validModelId(id) && brand && brandSlug && name && series && modelSlug && validReference(ref)))
    return null;
  return {
    brand,
    name,
    ref,
    id,
    slug: modelSlug,
    brandSlug,
    url: 'https://dials.co/watches/' + [brandSlug, series, modelSlug].join('/'),
    listingCount:
      typeof data.listingCount === 'number' &&
      Number.isSafeInteger(data.listingCount) &&
      data.listingCount >= 0
        ? data.listingCount
        : undefined,
  };
}

function validReference(value: string): boolean {
  return /^(?=.*\d)[a-z\d][a-z\d./ _-]{2,47}$/i.test(value);
}

function queryReference(ref: string, brand = ''): string {
  // Dials' free text filter is a substring search. Normalise punctuation
  // for digit-only Omega PICs, and tolerate both house-prefix spellings.
  const digits = ref.replace(/[-. ]/g, '');
  if (/^\d{14}$/.test(digits)) {
    return digits.replace(/^(\d{3})(\d{2})(\d{2})(\d{2})(\d{2})(\d{3})$/, '$1.$2.$3.$4.$5.$6');
  }
  if (brand === 'jaeger-lecoultre' && /^(?:JL)?Q\d{7}$/i.test(digits)) return digits.slice(-7);
  return brand && brand !== 'rolex' && brand !== 'tudor' ? ref : ref.replace(/^m(?=\d{4})/i, '');
}

function comparable(value: string): string {
  return value
    .toUpperCase()
    .normalize('NFD')
    .replace(/[^A-Z0-9]/g, '');
}

function matchesReference(ref: string, model: Model): boolean {
  const normalize = (value: string) =>
    comparable(/^(Tudor|Rolex)$/i.test(model.brand) ? value.replace(/^m(?=\d)/i, '') : value);
  return normalize(model.ref) === normalize(ref);
}

// Bare Rolex references sometimes map to a *single* full SKU. Never select
// one across multiple dial/bracelet variants simply by taking the first hit.
function matchesRolexBase(ref: string, model: Model): boolean {
  return (
    model.brandSlug === 'rolex' &&
    /-\d{4}$/.test(model.ref) &&
    matchesReference(ref, { ...model, ref: model.ref.slice(0, -5) })
  );
}

function referenceMatches(ref: string, candidates: Model[]) {
  const exact = candidates.filter((item) => matchesReference(ref, item));
  if (exact.length) return exact;
  return candidates.filter(
    (item) =>
      matchesRolexBase(ref, item) ||
      (item.brandSlug === 'jaeger-lecoultre' &&
        referenceKey(item.brand, ref) === referenceKey(item.brand, item.ref)),
  );
}

async function models(q: string, brand: string, signal: AbortSignal, pageSize = 32) {
  const params: Record<string, string> = { pageSize: String(pageSize) };
  if (q) params.q = q;
  if (brand) params.brand = brand;
  const result = await get('models', params, signal);
  const data = rows(result);
  const found = data.map(readModel).filter((model) => model !== null);
  return {
    found,
    complete: found.length === result.total,
    truncated: typeof result.total === 'number' && result.total > pageSize,
  };
}

// The models endpoint matches the model's name or reference, but does not
// search across brand + model. Split common prefixes into a separate filter.
const houses = [
  'Audemars Piguet',
  'A. Lange & Söhne',
  'Baume & Mercier',
  'Bell & Ross',
  'Blancpain',
  'Breguet',
  'Breitling',
  'Bulgari',
  'Cartier',
  'Casio',
  'Chopard',
  'Citizen',
  'Christopher Ward',
  'Doxa',
  'Glashütte Original',
  'Grand Seiko',
  'Hamilton',
  'Hublot',
  'IWC',
  'Jaeger-LeCoultre',
  'Longines',
  'Mido',
  'NOMOS Glashütte',
  'NOMOS Glashuette',
  'NOMOS Glashutte',
  'NOMOS',
  'Omega',
  'Orient',
  'Oris',
  'Panerai',
  'Patek Philippe',
  'Piaget',
  'Rado',
  'Richard Mille',
  'Rolex',
  'Seiko',
  'Sinn',
  'Swatch',
  'TAG Heuer',
  'Tissot',
  'Tudor',
  'Vacheron Constantin',
  'Zenith',
];

function houseSlug(house: string): string {
  if (house.startsWith('NOMOS')) return 'nomos-glashutte';
  return house
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-');
}

const brandNames = new Map(houses.map((house) => [comparable(house), houseSlug(house)]));

function splitBrand(query: string) {
  const parts = query.replace(/^watch(?:es)? +/i, '').split(' ');
  // Prefer the longest spelling, e.g. Grand Seiko before Seiko. Allow
  // spaces in place of hyphens and recognise a brand after the model.
  for (let length = Math.min(parts.length, 4); length > 0; length--) {
    for (let i = 0; i + length <= parts.length; i++) {
      const brand = brandNames.get(comparable(parts.slice(i, i + length).join('')));
      if (brand) {
        parts.splice(i, length);
        return { brand, model: parts.join(' ') };
      }
    }
  }
  const first = comparable(parts[0]);
  if (first !== 'WATCH') {
    for (const [name, brand] of brandNames) {
      if (nearWord(first, name)) return { brand, model: parts.slice(1).join(' ') };
    }
  }
  return { brand: '', model: parts.join(' ') };
}

// Dials only supports substring queries. On a miss, retrieve a bounded
// candidate set using intact words or the two halves of a misspelled name.
function alternatives(q: string) {
  const parts = q.split(/\s+/);
  if (parts.length === 1) {
    if (!/^\p{L}{5,}$/u.test(q)) return [];
    const size = Math.max(3, Math.floor(q.length / 2));
    return [q.slice(0, size), q.slice(-size)];
  }
  return parts.filter((part) => part.length >= 3).sort((a, b) => b.length - a.length);
}

export async function searchWatches(query: string): Promise<WatchSearchResult[]> {
  const clean = watchQuery(text(query));
  if (clean.length < 2 || clean.length > 100 || query.length > 100 || /[<>:@?=#]/.test(clean)) return [];
  const { brand, model } = splitBrand(clean);
  const q = queryReference(model, brand)
    .replace(/\bblack bay 58\b/i, 'Black Bay Fifty-Eight')
    .replace(/^submariner no date$/i, 'Submariner No-Date')
    .replace(/^speedmaster moonwatch$/i, 'Speedmaster Professional Moonwatch');
  if (!brand && !/[\p{L}\p{N}]{2}/u.test(q)) return [];
  const signal = AbortSignal.timeout(8000);
  const score = searchScore(q);
  const queries = [...new Set([q, ...alternatives(q)])].slice(0, 3);
  for (const term of queries) {
    const { found } = await models(term, brand, signal, term === q ? 32 : 100);
    const candidates = found
      .filter((item) => !brand || item.brandSlug === brand)
      .sort((a, b) => (b.listingCount ?? 0) - (a.listingCount ?? 0));
    if (found.length && !candidates.length) return [];
    const exact = referenceMatches(model, candidates);
    const matches = exact.length
      ? exact
      : ranked(candidates, (item) => (q ? score(item.name, item.ref) : 1));
    if (matches.length)
      return matches.slice(0, 12).map(({ id, brand, name, ref, url, listingCount }) => ({
        id,
        brand,
        name,
        ref,
        url,
        listingCount,
      }));
  }
  return [];
}

function readSpecs(data: Data): Record<string, string> {
  const specs: Record<string, string> = {};
  const caliber = object(data.caliber) ? data.caliber : {};
  if (positive(data.diameter)) specs.Diameter = data.diameter + ' mm';
  if (positive(data.thickness)) specs.Thickness = data.thickness + ' mm';
  if (positive(data.lugWidth)) specs['Lug width'] = data.lugWidth + ' mm';
  const movement = [text(caliber.movement), text(caliber.reference)].filter(Boolean).join(' · ');
  if (movement) specs.Movement = movement;
  if (positive(data.waterResistance)) specs['Water resistance'] = data.waterResistance + ' m';
  if (positive(caliber.powerReserve)) specs['Power reserve'] = caliber.powerReserve + ' h';
  if (text(data.glass)) specs.Crystal = text(data.glass);
  if (Array.isArray(data.caseMaterials)) {
    const materials = data.caseMaterials.map(text).filter(Boolean).join(', ');
    if (materials) specs['Case material'] = materials;
  }
  if (positive(data.releaseYear)) specs.Introduced = String(data.releaseYear);
  return specs;
}

function readAsk(row: Data, model: Model, ref: string, currency: string): Quote | null {
  if (row.modelId !== model.id || row.status !== 'ACTIVE' || row.availability !== 'IN_STOCK')
    return null;
  if (row.delistedAt || row.reservedAt || !positive(row.price)) return null;
  if (typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency)) return null;
  // A seller giving only a base reference has not confirmed a particular
  // dial or bracelet, even when Dials linked the listing to a full SKU.
  if (referenceKey(model.brand, text(row.scrapedReference)) !== referenceKey(model.brand, model.ref))
    return null;
  if (text(row.scrapedBrand) && brandKey(text(row.scrapedBrand)) !== brandKey(model.brand)) return null;
  const stamp = text(row.lastSeenAt);
  const date = stamp.slice(0, 10);
  const reported = new Date(stamp);
  if (
    !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/.test(stamp) ||
    !Number.isFinite(reported.getTime()) ||
    reported.toISOString().slice(0, 10) !== date ||
    reported.getTime() > Date.now()
  )
    return null;
  const amount =
    row.currency === currency
      ? row.price
      : currency === 'USD'
        ? row.priceUSD
        : row.convertedCurrency === currency
          ? row.convertedPrice
          : null;
  if (!positive(amount)) return null;
  const seller = object(row.provider) ? text(row.provider.name) : '';
  const original = row.currency !== currency ? ' · originally ' + row.currency + ' ' + row.price : '';
  return {
    ref,
    type: 'ask',
    date,
    amount,
    currency,
    source: seller ? seller + ' via Dials' : 'Dials',
    url: model.url,
    note: 'Last seen on this date' + original,
  };
}

/** Explicit lookups only. A reference with multiple possible matches yields no automatic result. */
export async function liveWatch(ref: string, brand = '', currency = 'USD'): Promise<LiveWatch> {
  const empty: LiveWatch = { quotes: [], specs: {} };
  ref = text(ref);
  if (!validReference(ref) || !liveCurrencies.includes(currency)) return empty;
  const signal = AbortSignal.timeout(10_000);
  // Search by the reference alone. Check the maker locally, and scope a
  // second request only if a short code such as NOMOS 389 overflowed the page.
  const expected = brandKey(brand);
  const filter = brandNames.get(expected.toUpperCase()) ?? '';
  const q = queryReference(ref, filter);
  let result = await models(q, '', signal);
  if (result.truncated && filter) result = await models(q, filter, signal);
  const { found, complete } = result;
  const candidates = found.filter(
    (item) => (!filter || item.brandSlug === filter) && (!brand || brandKey(item.brand) === expected),
  );
  const matches = referenceMatches(ref, candidates);
  if (matches.length !== 1 || !complete) return empty;
  const model = matches[0];
  if (matchesRolexBase(ref, model)) {
    const suffix = rolexVariants[comparable(ref).replace(/^M/, '')];
    if (suffix && !model.ref.endsWith('-' + suffix)) return empty;
  }
  return loadModel(model, ref, currency, signal);
}

// An explicit selection has a Dials ID. Resolving that ID avoids guessing
// among similar references or assuming the reference is globally unique.
export async function liveModel(id: string, currency: string): Promise<LiveWatch> {
  const empty: LiveWatch = { quotes: [], specs: {} };
  if (!validModelId(id) || !liveCurrencies.includes(currency)) return empty;
  const signal = AbortSignal.timeout(10_000);
  const result = await get('models', { id }, signal);
  const data = rows(result);
  if (result.total !== 1 || data.length !== 1) return empty;
  const model = readModel(data[0]);
  if (!model || model.id !== id) return empty;
  return loadModel(model, model.ref, currency, signal);
}

async function loadModel(
  model: Model,
  ref: string,
  currency: string,
  signal: AbortSignal,
): Promise<LiveWatch> {
  // The v1 OpenAPI uses the brand and model *slugs*. Unknown filter keys
  // are ignored by the API, so also enforce modelId on every response row.
  const [details, offers] = await Promise.all([
    get('models/' + model.brandSlug + '/' + model.slug, {}, signal),
    model.listingCount === 0
      ? { data: [] }
      : get(
          'listings',
          {
            brand: model.brandSlug,
            model: model.slug,
            status: 'ACTIVE',
            availability: 'IN_STOCK',
            pageSize: '24',
            currency,
          },
          signal,
        ),
  ]);
  if (details.id !== model.id || text(details.referenceNumber) !== model.ref)
    return { quotes: [], specs: {} };
  const seen = new Set<string>();
  const quotes: Quote[] = [];
  for (const row of rows(offers)) {
    const id = text(row.id);
    if (!id || seen.has(id)) continue;
    const quote = readAsk(row, model, ref, currency);
    if (!quote) continue;
    quotes.push(quote);
    seen.add(id);
  }
  return {
    ref: model.ref,
    name: model.name,
    brand: model.brand,
    source: { label: 'Dials', url: model.url },
    specs: readSpecs(details),
    quotes: quotes.sort((a, b) => b.date.localeCompare(a.date)),
  };
}
