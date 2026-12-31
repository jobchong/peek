import test from 'node:test';
import assert from 'node:assert/strict';
import { modifyLibrary, sanitizeItem, saveLimit } from '../src/shared/library';
import { defaults, type Item, type Saved } from '../src/shared/types';
import {
  cleanSpecs,
  formatPrice,
  isAutoSite,
  money,
  pageLink,
  partitionQuotes,
  safeLink,
  sitePattern,
} from '../src/shared/utils';
import { watchItem, liveReading, visualReading, watchReading } from '../src/shared/reading';
import { watches } from '../src/catalog';
import { quotes } from '../src/dashboard/common';
import { offlineQuotes, type Quote } from '../src/market';

const tudor = watches.find((w) => w.ref === 'M79030N-0001')!;
const item: Item = {
  ...watchItem(tudor, 'reference'),
  url: 'https://site.example/watch?token=private#fragment',
  price: { amount: 3814, currency: 'SGD', raw: 'S$3,814' },
};
const now = new Date('2026-12-31T03:14:15Z');
const nextDay = new Date('2027-01-01T03:14:15Z');

test('saved items retain the public page, strip query and credentials, and reject invalid input', () => {
  assert.equal(pageLink(item.url), 'https://site.example/watch');
  assert.equal(sanitizeItem(item).url, 'https://site.example/watch');
  for (const bad of [
    'javascript:alert(1)',
    'file:///document',
    'data:text/html,x',
    'https://name:secret@site.example',
    '//site.example',
    'chrome://extensions/',
  ]) {
    assert.equal(safeLink(bad), undefined);
    assert.equal(sitePattern(bad), undefined);
  }
  const cleaned = sanitizeItem({
    ...item,
    price: { amount: Infinity, currency: 'EUR', raw: 'a' },
    sources: [{ label: 'text', url: 'javascript:void(0)' }],
  });
  assert.equal(cleaned.price, undefined);
  assert.deepEqual(cleaned.sources, []);
  assert.throws(() => sanitizeItem({ ...item, title: ' ' }), /no title/);
  const facts = cleanSpecs(
    JSON.parse('{"__proto__":"bad","constructor":"no","Dial":"black","coefficient":7}'),
  );
  assert.deepEqual(Object.entries(facts), [['Dial', 'black']]);
  assert.equal(Object.getPrototypeOf(facts), null);
});
test('site access does not spill across subdomains or protocols', () => {
  const site = sitePattern('https://one.example/product?param')!;
  assert.equal(site, 'https://one.example/*');
  assert.equal(sitePattern('https://chromewebstore.google.com/detail/foo'), undefined);
  const settings = { ...defaults, sites: [site] };
  assert.equal(isAutoSite(settings, 'https://one.example/second'), true);
  assert.equal(isAutoSite(settings, 'http://one.example/second'), false);
  assert.equal(isAutoSite(settings, 'https://two.one.example/'), false);
  assert.equal(isAutoSite({ ...settings, everywhere: true }, 'chrome://settings/'), false);
  assert.equal(defaults.autoMarket, false);
  assert.equal(defaults.ambient, false);
  assert.equal(defaults.everywhere, false);
});
test('saving is explicit and observation deduplication accounts for listing, day, amount and currency', () => {
  const empty: Saved[] = [];
  assert.equal(modifyLibrary(empty, 'observe', item, now), empty);
  const stored = modifyLibrary(empty, 'save', item, now);
  assert.equal(stored[0].observations.length, 1);
  assert.equal(stored[0].observations[0].url, 'https://site.example/watch');
  assert.equal(stored[0].observations[0].type, 'ask');
  assert.equal(modifyLibrary(stored, 'observe', item, now), stored);
  const changed = modifyLibrary(
    stored,
    'observe',
    { ...item, price: { ...item.price!, amount: 3720 } },
    now,
  );
  assert.equal(changed[0].observations.length, 2);
  assert.equal(changed[0].observations[0].amount, 3720);
  assert.equal(stored[0].item.price?.amount, 3814);
  const other = modifyLibrary(changed, 'observe', { ...item, url: 'https://site.example/other' }, now);
  assert.equal(other[0].observations.length, 3);
  assert.equal(other[0].observations[0].url, 'https://site.example/other');
  assert.equal(other[0].item.url, 'https://site.example/watch');
  assert.equal(other[0].item.price?.amount, 3720);
  const next = modifyLibrary(other, 'observe', item, nextDay);
  assert.equal(next[0].observations.length, 4);
  assert.equal(next[0].savedAt, now.toISOString());
  for (const confidence of ['name', 'visual', 'suggestion'] as const) {
    assert.equal(modifyLibrary(stored, 'observe', { ...item, confidence }, nextDay), stored);
  }
  assert.deepEqual(modifyLibrary(next, 'remove', item), []);
});
test('local collection and observations are bounded, including repeated changes on the same day', () => {
  let saved: Saved[] = [];
  for (let i = 0; i < saveLimit; i++)
    saved = modifyLibrary(saved, 'save', { ...item, id: 'item' + i }, now);
  assert.throws(() => modifyLibrary(saved, 'save', item), /100 items/);
  for (let i = 0; i < 52; i++)
    saved = modifyLibrary(
      saved,
      'observe',
      { ...item, id: 'item0', price: { ...item.price!, amount: 3700 + i } },
      now,
    );
  assert.equal(saved[0].observations.length, 30);
  assert.equal(saved[0].observations[0].amount, 3751);
  assert.equal(saved[0].observations.at(-1)!.amount, 3722);
});
test('prices do not pool asks, recorded sales, retail, saved observations or different currencies', () => {
  const base = offlineQuotes(tudor.ref)[0];
  const series: Quote[] = [
    ...offlineQuotes(tudor.ref),
    { ...base, type: 'ask', amount: 800 },
    { ...base, type: 'ask', amount: 1200 },
    { ...base, type: 'ask', amount: 1, source: 'Saved listing' },
    { ...base, currency: 'SGD', amount: 8400 },
    { ...base, type: 'retail', amount: 3700 },
    { ...base, currency: 'XXX' },
    { ...base, amount: NaN },
  ];
  const groups = partitionQuotes(series);
  assert.equal(groups.length, 5);
  assert.equal(groups.find((g) => g.type === 'sale' && g.currency === 'USD')?.median, 4000);
  assert.equal(
    groups.find((g) => g.type === 'ask' && g.rows[0].source !== 'Saved listing')?.median,
    1000,
  );
  const bare = { amount: 199, currency: '', raw: '$199' };
  assert.equal(formatPrice(bare), '$199');
  assert.equal(money(3814, 'SGD'), 'SGD 3,814');
  assert.deepEqual(modifyLibrary([], 'save', { ...item, price: bare })[0].observations, []);
});
test('visual guesses never assign a precise offer, automatic source or proven reference', () => {
  const page = { ...watchReading(tudor), item };
  const suggestion = visualReading(
    { title: 'Tudor Black Bay 58', description: 'Black dial', query: tudor.ref, alternatives: [] },
    page,
  );
  assert.equal(suggestion.item.ref, undefined);
  assert.equal(suggestion.item.price, undefined);
  assert.equal(suggestion.item.confidence, 'visual');
  assert.ok(suggestion.choices.some((w) => w.ref === tudor.ref));
  assert.deepEqual(suggestion.quotes, []);
  assert.deepEqual(suggestion.item.sources, []);
  assert.equal(liveReading({ quotes: [], specs: {} }), undefined);
  assert.equal(
    liveReading({
      quotes: [],
      specs: {},
      brand: 'Tudor',
      name: 'BB58',
      ref: tudor.ref,
      source: { label: 'unknown', url: 'data:text/plain,hi' },
    }),
    undefined,
  );
});

test('a chosen model only inherits local prices with a complete reference and matching brand', () => {
  const pick = (brand: string, ref: string) =>
    liveReading({
      brand,
      ref,
      name: 'Selected model',
      specs: { Diameter: '37 mm' },
      source: { label: 'Dials', url: 'https://dials.co/watches/example' },
      quotes: [],
    })!;
  for (const [brand, ref] of [
    ['Tudor', 'M79030N-0001-A'],
    ['Tudor', '79030N'],
    ['Omega', 'SBGA211'],
    ['Seiko', 'SPB143J1-123'],
  ]) {
    const selected = pick(brand, ref);
    assert.equal(selected.item.brand, brand);
    assert.equal(selected.item.ref, ref);
    assert.equal(selected.item.specs.Diameter, '37 mm');
    assert.deepEqual(selected.quotes, []);
    assert.deepEqual(quotes(selected.item), []);
  }
  const selected = pick('TUDOR', '79030N-0001');
  assert.equal(selected.item.ref, tudor.ref);
  assert.ok(selected.quotes.some((q) => q.type === 'sale'));
  assert.deepEqual(quotes(selected.item), selected.quotes);
});
