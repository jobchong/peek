import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { watches } from '../src/catalog';
import { rolexVariants } from '../src/catalog/rolex';
import {
  liveCurrencies,
  liveModel,
  liveWatch,
  marketGuide,
  offlineQuotes,
  searchWatches,
} from '../src/market';

test('bundled prices are dated, sourced, immutable examples for the exact reference', () => {
  const ref = 'M79030N-0001';
  const sales = offlineQuotes(ref).filter((row) => row.type === 'sale');
  assert.deepEqual(
    sales.map((row) => [row.date, row.amount, row.currency]),
    [
      ['2026-08-24', 4300, 'USD'],
      ['2026-04-19', 4000, 'USD'],
      ['2026-04-05', 3450, 'USD'],
    ],
  );
  assert.ok(
    sales.every((row) => row.ref === ref && row.source && row.note && row.url.startsWith('https://')),
  );
  assert.deepEqual(
    sales.map((q) => q.note?.slice(0, 4)),
    ['2026', '2022', '2021'],
  );
  assert.ok(sales.every((q) => q.note?.includes('reported winning bid before fees')));
  sales[0].amount = 1;
  assert.equal(offlineQuotes('79030n-0001').find((row) => row.type === 'sale')?.amount, 4300);
  assert.ok(offlineQuotes('124060-0001').some((row) => row.amount === 7700 && row.currency === 'GBP'));
  assert.equal(offlineQuotes('310.30.42.50.01.002').find((row) => row.type === 'sale')?.amount, 6300);
  assert.equal(marketGuide(ref)?.url, 'https://watch.markets/watches/tudor-black-bay-58-m79030n-0001');
  for (const unknown of ['79030N', 'M79030N-0002', '124060-0002', '12406', 'constructor']) {
    assert.deepEqual(offlineQuotes(unknown), []);
    assert.equal(marketGuide(unknown), null);
  }
});

test('Rolex price aliases require the same dial and bracelet variant as the catalog', () => {
  for (const [base, suffix] of Object.entries(rolexVariants)) {
    const expected = offlineQuotes(base);
    assert.ok(expected.length);
    for (const ref of [base + '-' + suffix, 'M' + base + '-' + suffix, 'm' + base.toLowerCase()]) {
      assert.deepEqual(
        offlineQuotes(ref),
        expected.map((q) => ({ ...q, ref })),
      );
      assert.deepEqual(marketGuide(ref), marketGuide(base));
    }
  }
  const starbucks = offlineQuotes('M126610LV-0002')[0];
  assert.equal(starbucks.amount, 12550);
  assert.match(starbucks.url, /126610lv-0002-263261$/);
  for (const ref of [
    '126610LV-0001',
    'M126710BLRO-0001',
    '126334-0003',
    '126500LN-0002',
    'M126200-0026',
    '224270-0002',
    '226570-0002',
    '126710GRNR-0004',
  ]) {
    assert.deepEqual(offlineQuotes(ref), []);
    assert.equal(marketGuide(ref), null);
  }
});

test('catalog prices keep sales, local retail checks and optional guide links separate', () => {
  const lots = new Set<string>();
  for (const watch of watches) {
    const prices = offlineQuotes(watch.ref);
    const guide = marketGuide(watch.ref);
    if (guide) assert.equal(new URL(guide.url).origin, 'https://watch.markets');
    for (const [index, row] of prices.entries()) {
      assert.equal(row.ref, watch.ref);
      assert.ok(row.amount > 0 && Number.isFinite(row.amount));
      assert.match(row.currency, /^[A-Z]{3}$/);
      assert.equal(new Date(row.date).toISOString().slice(0, 10), row.date);
      if (index) assert.ok(prices[index - 1].date >= row.date);
      assert.equal(new URL(row.url).protocol, 'https:');
      assert.ok(row.source && row.note);
      if (row.type === 'sale') {
        assert.ok(!lots.has(row.url), 'Duplicate lot ' + row.url);
        lots.add(row.url);
      } else {
        assert.equal(row.type, 'retail');
        assert.match(row.note, /checked on this date/);
      }
    }
  }
  const snowflake = offlineQuotes('SBGA211');
  assert.deepEqual(
    snowflake.map((q) => [q.type, q.currency, q.amount]),
    [
      ['retail', 'SGD', 8700],
      ['sale', 'USD', 5400],
    ],
  );
  assert.equal(offlineQuotes('F-91W-1')[0].amount, 25);
  assert.match(offlineQuotes('WSSA0029')[0].note!, /Retailer/);
});

// Synthetic payloads matching the documented public Dials v1 API. The test
// never requests data from a remote service.
const submariner = {
  id: 'model',
  slug: '124060-0001',
  referenceNumber: '124060-0001',
  name: 'Submariner No-Date',
  brand: { slug: 'rolex', name: 'Rolex' },
  series: { slug: 'submariner' },
  listingCount: 2,
};
const listing = {
  id: 'listing',
  modelId: 'model',
  provider: { name: 'Dealer' },
  scrapedReference: 'M124060-0001',
  scrapedBrand: 'Rolex',
  status: 'ACTIVE',
  availability: 'IN_STOCK',
  lastSeenAt: '2025-09-12T12:34:56.123Z',
  price: 8000,
  currency: 'EUR',
  priceUSD: 10000,
  convertedCurrency: 'SGD',
  convertedPrice: 13000,
  url: 'javascript:untrusted',
};

function stub(t: TestContext, resolve: (url: URL) => unknown): URL[] {
  const requests: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    const url = new URL(input);
    requests.push(url);
    assert.equal(url.origin, 'https://api.dials.co');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    const value = resolve(url);
    return value instanceof Response ? value : Response.json(value);
  });
  return requests;
}

test('Dials sends only the reference and filters and keeps asks dated and attributed', async (t) => {
  const calls = stub(t, (url) => {
    if (url.pathname === '/v1/models') {
      assert.equal(url.searchParams.get('q'), '124060');
      assert.equal(url.searchParams.has('brand'), false);
      return { data: [submariner], total: 1 };
    }
    if (url.pathname === '/v1/models/rolex/124060-0001') {
      return {
        ...submariner,
        diameter: 41,
        thickness: null,
        waterResistance: 300,
        caliber: { movement: 'Automatic', reference: '3230', powerReserve: 70 },
      };
    }
    assert.equal(url.pathname, '/v1/listings');
    assert.equal(url.searchParams.get('brand'), 'rolex');
    assert.equal(url.searchParams.get('model'), submariner.slug);
    assert.equal(url.searchParams.get('currency'), 'SGD');
    return {
      data: [
        listing,
        listing,
        { ...listing, id: 'other', lastSeenAt: '2025-09-13', price: 14000, currency: 'SGD' },
      ],
    };
  });
  assert.ok(liveCurrencies.includes('SGD'));
  const result = await liveWatch('124060', 'ROLEX', 'SGD');
  assert.equal(calls.length, 3);
  assert.equal(result.ref, '124060-0001');
  assert.equal(result.specs.Diameter, '41 mm');
  assert.equal(result.specs.Thickness, undefined);
  assert.equal(result.specs['Power reserve'], '70 h');
  assert.equal(result.source?.url, 'https://dials.co/watches/rolex/submariner/124060-0001');
  assert.deepEqual(
    result.quotes.map((q) => [q.type, q.amount, q.currency, q.date]),
    [
      ['ask', 14000, 'SGD', '2025-09-13'],
      ['ask', 13000, 'SGD', '2025-09-12'],
    ],
  );
  assert.ok(result.quotes.every((q) => q.source.includes('Dials') && q.url === result.source?.url));
  assert.match(result.quotes[1].note!, /EUR 8000/);
});

test('rejects other models, stale statuses, absent prices, wrong currencies and impossible dates', async (t) => {
  const invalid = [
    { modelId: 'wrong' },
    { scrapedReference: '124060-0002' },
    { scrapedReference: '124060' },
    { scrapedBrand: 'Other' },
    { scrapedReference: null },
    { status: 'DELISTED' },
    { delistedAt: '2025-06-01' },
    { availability: 'SOLD' },
    { reservedAt: '2025-05-01' },
    { price: 0 },
    { currency: null },
    { currency: 'EURX' },
    { convertedPrice: null },
    { convertedCurrency: 'JPY' },
    { price: '200' },
    { lastSeenAt: '2025-02-30' },
    { lastSeenAt: '2025-09-12garbage' },
    { lastSeenAt: '2025-09-12T32:01:40.000Z' },
    { lastSeenAt: null },
    { lastSeenAt: '2999-10-10' },
  ];
  stub(t, (url) => {
    if (url.pathname === '/v1/models') return { data: [submariner], total: 1 };
    if (url.pathname === '/v1/listings')
      return { data: invalid.map((row, index) => ({ ...listing, ...row, id: String(index) })) };
    return submariner;
  });
  assert.deepEqual((await liveWatch('124060', 'Rolex', 'SGD')).quotes, []);
});

test('a partial, ambiguous, cross-brand or unsafe model result does not trigger a second request', async (t) => {
  let data = [submariner];
  let total = 1;
  const calls = stub(t, () => ({ data, total }));
  assert.equal((await liveWatch('124060', 'Omega')).source, undefined);
  total = 2;
  assert.equal((await liveWatch('124060')).source, undefined);
  data = [submariner, { ...submariner, id: 'other', referenceNumber: '124060-0002' }];
  assert.equal((await liveWatch('124060')).source, undefined);
  total = 1;
  data = [{ ...submariner, slug: '124060-0002', referenceNumber: '124060-0002' }];
  assert.equal((await liveWatch('124060')).source, undefined);
  data = [{ ...submariner, slug: '../../unexpected' }];
  assert.equal((await liveWatch('124060')).source, undefined);
  assert.equal(calls.length, 5);
});

test('exact Tudor match tolerates the house prefix and skips empty listings', async (t) => {
  const bb = {
    ...submariner,
    brand: { slug: 'tudor', name: 'Tudor' },
    series: { slug: 'black-bay-58' },
    name: 'Black Bay Fifty-Eight',
    slug: '79030n-0001',
    referenceNumber: '79030N-0001',
    listingCount: 0,
  };
  const calls = stub(t, (url) => {
    if (url.pathname === '/v1/models') {
      assert.equal(url.searchParams.get('q'), '79030N-0001');
      return { data: [bb], total: 1 };
    }
    return { ...bb, thickness: 11.9 };
  });
  const result = await liveWatch('M79030N-0001', 'Tudor');
  assert.equal(calls.length, 2);
  assert.equal(result.specs.Thickness, '11.9 mm');
  assert.deepEqual(result.quotes, []);
  assert.equal(result.source?.url, 'https://dials.co/watches/tudor/black-bay-58/79030n-0001');
});

test('short references use a recognized brand filter without forwarding arbitrary page text', async (t) => {
  const model = {
    ...submariner,
    brand: { name: 'Nomos Glashütte', slug: 'nomos-glashutte' },
    referenceNumber: '389',
    slug: '389',
    name: 'Orion 38',
    series: { slug: 'orion' },
    listingCount: 0,
  };
  const calls = stub(t, (url) => {
    if (url.pathname !== '/v1/models') return model;
    if (!url.searchParams.has('brand')) return { data: [], total: 194 };
    return { data: [model], total: 1 };
  });
  assert.equal((await liveWatch('389', 'NOMOS')).ref, '389');
  assert.equal(calls[0].searchParams.has('brand'), false);
  assert.equal(calls[1].searchParams.get('brand'), 'nomos-glashutte');
  assert.equal((await searchWatches('NOMOS Glashuette Orion'))[0].ref, '389');
  assert.equal(calls[3].searchParams.get('q'), 'Orion');
  assert.equal((await liveWatch('389', 'Private page title')).source, undefined);
  assert.equal(calls[4].searchParams.has('brand'), false);
  assert.equal(calls.length, 5);
});

test('search supports brand + model queries, normalizes Omega PICs, and drops unknown fields', async (t) => {
  const calls = stub(t, () => ({
    data: [
      { ...submariner, thumbnailUrl: 'https://images.dials.co/x' },
      { ...submariner, slug: 'a/b' },
    ],
    total: 2,
  }));
  const results = await searchWatches(' Rolex   Submariner No Date ');
  assert.equal(calls[0].searchParams.get('q'), 'Submariner No-Date');
  assert.equal(calls[0].searchParams.get('brand'), 'rolex');
  assert.deepEqual(results, [
    {
      id: 'model',
      listingCount: 2,
      brand: 'Rolex',
      ref: '124060-0001',
      name: 'Submariner No-Date',
      url: 'https://dials.co/watches/rolex/submariner/124060-0001',
    },
  ]);
  await searchWatches('Omega 31030425001002');
  assert.equal(calls[1].searchParams.get('q'), '310.30.42.50.01.002');
  await searchWatches('Tudor BB58');
  assert.equal(calls[2].searchParams.get('q'), 'Black Bay Fifty-Eight');
  assert.deepEqual(await searchWatches('Bell & Ross BR 03'), []);
  assert.equal(calls[3].searchParams.get('brand'), 'bell-and-ross');
});

test('bad inputs make no request and network errors are distinct from missing records', async (t) => {
  const calls = stub(t, () => new Response(null, { status: 429 }));
  for (const query of [
    'https://shop.test/private/124060',
    'user@example.com',
    'Ｕｓｅｒ＠ｅｘａｍｐｌｅ．ｃｏｍ',
    ' ',
    'x'.repeat(101),
  ]) {
    assert.deepEqual(await searchWatches(query), []);
    assert.deepEqual((await liveWatch(query)).quotes, []);
  }
  assert.deepEqual((await liveWatch('124060', 'Rolex', 'XYZ')).quotes, []);
  assert.equal(calls.length, 0);
  await assert.rejects(liveWatch('124060'), /429/);
});

test('a generic watch label cannot be mistaken for the brand Swatch', async (t) => {
  const calls = stub(t, () => ({ data: [submariner], total: 1 }));
  assert.equal((await searchWatches('Watch 124060'))[0].ref, submariner.referenceNumber);
  assert.equal(calls[0].searchParams.has('brand'), false);
  assert.equal(calls[0].searchParams.get('q'), '124060');
});

const moon = {
  id: 'moon',
  brand: { name: 'Jaeger-LeCoultre', slug: 'jaeger-lecoultre' },
  series: { slug: 'master-ultra-thin' },
  name: 'Master Ultra Thin Moon Stainless Steel / Silver',
  referenceNumber: 'Q1368430',
  slug: 'q1368430',
  listingCount: 0,
};

test('a Chrono24 reference uses no seller title and prefers the literal JLC model', async (t) => {
  const older = { ...moon, id: 'old', referenceNumber: '1368420', slug: '1368420' };
  const numeric = { ...moon, id: 'other', referenceNumber: '1368430', slug: '1368430' };
  const calls = stub(t, (url) => {
    if (url.pathname === '/v1/models') {
      assert.equal(url.searchParams.has('brand'), false);
      const data = [numeric, older, moon, { ...moon, id: 'different-maker', brand: submariner.brand }];
      return { data, total: data.length };
    }
    return [older, numeric, moon].find((model) => url.pathname.endsWith('/' + model.slug));
  });
  assert.equal((await liveWatch('Q1368420', moon.brand.name)).ref, '1368420');
  assert.equal((await liveWatch('Q1368430', moon.brand.name)).ref, 'Q1368430');
  assert.equal((await liveWatch('1368430', moon.brand.name)).ref, '1368430');
  assert.equal((await liveWatch('Q1368480', moon.brand.name)).source, undefined);
  assert.deepEqual(
    calls.filter((u) => u.pathname === '/v1/models').map((u) => u.searchParams.get('q')),
    ['1368420', '1368430', '1368430', '1368480'],
  );
  assert.equal(calls.length, 7);
});

test('a seller title searches the model within its brand and surfaces listed variants first', async (t) => {
  const blue = {
    ...moon,
    id: 'blue',
    name: 'Master Ultra Thin Moon Blue',
    referenceNumber: 'Q1368480',
    slug: 'q1368480',
    listingCount: 3,
  };
  const calls = stub(t, () => ({
    data: [moon, blue, { ...moon, id: 'other', brand: submariner.brand, listingCount: 99 }],
    total: 3,
  }));
  const results = await searchWatches('Jaeger-LeCoultre Master Ultra Thin Moon full set');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].searchParams.get('brand'), 'jaeger-lecoultre');
  assert.equal(calls[0].searchParams.get('q'), 'Master Ultra Thin Moon');
  assert.deepEqual(
    results.map(({ id, listingCount }) => [id, listingCount]),
    [
      ['blue', 3],
      ['moon', 0],
    ],
  );
});

test('Dials broadens a missed name, then requires all model terms even for fuzzy suggestions', async (t) => {
  const calls = stub(t, (url) => {
    assert.equal(url.searchParams.get('brand'), 'jaeger-lecoultre');
    if (url.searchParams.get('q') !== 'Master') return { data: [], total: 0 };
    return {
      data: [{ ...moon, name: 'Master Ultra Thin Calendar', id: 'wrong', listingCount: 12 }, moon],
      total: 2,
    };
  });
  for (const query of ['JLC Moon Master Ulrta Thin', 'Master Ultra Thin Moon Jaeger LeCoultre']) {
    const results = await searchWatches(query);
    assert.deepEqual(
      results.map((item) => item.ref),
      ['Q1368430'],
    );
  }
  assert.equal(calls.length, 4);
  assert.equal(calls[0].searchParams.get('q'), 'Moon Master Ulrta Thin');
  assert.equal(calls[1].searchParams.get('q'), 'Master');
});

test('single-word typos use a bounded fallback, while references are never spell-corrected', async (t) => {
  const calls = stub(t, (url) => {
    if (url.searchParams.get('q') === 'Subma') return { data: [submariner], total: 1 };
    return { data: [], total: 0 };
  });
  assert.equal((await searchWatches('Rolxe Submarienr'))[0].ref, '124060-0001');
  assert.equal(calls[1].searchParams.get('brand'), 'rolex');
  assert.equal(calls.length, 2);
  assert.deepEqual(await searchWatches('Rolex 124060-0002'), []);
  assert.deepEqual(await searchWatches('full set'), []);
  assert.equal(calls.length, 3);
  assert.deepEqual(await searchWatches('JLC One Two Three Four Five'), []);
  assert.equal(calls.length, 6);
});

test('a chosen Dials model is resolved by ID alone and keeps only its verified offers', async (t) => {
  const calls = stub(t, (url) => {
    if (url.pathname === '/v1/models') {
      assert.deepEqual([...url.searchParams], [['id', submariner.id]]);
      return { data: [submariner], total: 1 };
    }
    if (url.pathname === '/v1/listings')
      return { data: [listing, { ...listing, id: 'unrelated', modelId: 'other' }] };
    return { ...submariner, diameter: 41 };
  });
  const picked = await liveModel(submariner.id, 'SGD');
  assert.equal(calls.length, 3);
  assert.equal(picked.specs.Diameter, '41 mm');
  assert.deepEqual(
    picked.quotes.map((q) => [q.ref, q.amount]),
    [['124060-0001', 13000]],
  );
});

test('a bad, missing, ambiguous or mismatched ID cannot resolve to a different watch', async (t) => {
  let total = 1;
  const calls = stub(t, (url) =>
    url.pathname === '/v1/models' ? { data: [moon], total } : { ...moon, id: 'different' },
  );
  for (const id of ['', 'id?key=value', '../model', 'https://example.com', 'a'.repeat(101)])
    assert.equal((await liveModel(id, 'SGD')).source, undefined);
  assert.equal((await liveModel(moon.id, 'XYZ')).source, undefined);
  assert.equal(calls.length, 0);
  assert.equal((await liveModel('other', 'SGD')).source, undefined);
  total = 2;
  assert.equal((await liveModel(moon.id, 'SGD')).source, undefined);
  assert.equal(calls.length, 2);
  total = 1;
  assert.equal((await liveModel(moon.id, 'SGD')).source, undefined);
  assert.equal(calls.length, 4);
});
