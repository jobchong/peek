import assert from 'node:assert/strict';
import test from 'node:test';
import { lookupReference, manufacturerProduct } from '../src/catalog/manufacturers';
import products from '../src/catalog/products.json';
import { sitemaps, type Maker } from '../src/catalog/sitemaps';
import { catalogWatch } from '../src/catalog';
import { manufacturerSource, watchItem } from '../src/shared/reading';
import { masterMoons } from '../src/catalog/moon';
import { offlineQuotes, watchChartsListings } from '../src/market';

test('each published product resolves offline to its original page and full reference', () => {
  for (const brand of Object.keys(sitemaps) as Maker[]) {
    const { base, route } = sitemaps[brand];
    const seen = new Set<string>();
    for (const [prefix, refs] of Object.entries(products[brand])) {
      for (const ref of refs.split(' ')) {
        const product = manufacturerProduct(ref, brand);
        assert.ok(product, brand + ' ' + ref);
        assert.equal(product.brand, brand);
        assert.equal(product.ref, ref.toUpperCase());
        assert.equal(product.url.startsWith(base), true);
        const path = route.exec(product.url.slice(base.length));
        assert.equal(path?.[1], prefix);
        assert.equal(path?.[2], ref);
        assert.ok(!seen.has(product.ref));
        seen.add(product.ref);
      }
    }
    assert.ok(seen.size);
  }
});

test('manufacturer lookups allow documented spellings and keep configuration suffixes', () => {
  for (const [brand, ref, path] of [
    ['Jaeger-LeCoultre', '136 84 30', 'moon-stainless-steel-q1368430'],
    ['Jaeger-LeCoultre', 'JLQ1368430', 'moon-stainless-steel-q1368430'],
    ['Rolex', '126334-0003', '/datejust/m126334-0003'],
    ['Rolex', 'M126334-0028', '/datejust/m126334-0028'],
    ['Tudor', '79000N0001', '/black-bay-54/m79000n-0001'],
    ['Grand Seiko', 'SBGD201', '/collections/sbgd201j'],
    ['Grand Seiko', 'SBGA211', '/collections/sbga211g'],
    ['Seiko', 'srpd55', '/5sports/srpd55'],
    ['Seiko', 'SRPD55K2', '/5sports/srpd55k2'],
    ['Tissot', 'T137.407.11.041.00', '/T1374071104100.html'],
  ]) {
    const product = manufacturerProduct(ref, brand);
    assert.ok(product && product.url.endsWith(path), brand + ' ' + ref);
    assert.equal(manufacturerProduct(ref)?.url, product.url);
    assert.equal(manufacturerProduct(ref, 'Other'), undefined);
  }
  for (const ref of [
    '126334',
    'M126334-9999',
    'Q1368431',
    'Q1368420',
    'SBGD201G',
    'SBGA211-01',
    '../Q1368430',
    'Q1368430?test',
  ]) {
    assert.equal(manufacturerProduct(ref), undefined, ref);
  }
});

test('current and archived watches use their own sources and only published retail checks', () => {
  for (const watch of masterMoons) {
    const link = manufacturerSource(watchItem(watch, 'reference'));
    assert.equal(link?.url, watch.sources[0].url);
    const retail = offlineQuotes(watch.ref).filter((q) => q.type === 'retail');
    if (link?.url.includes('.pdf')) assert.equal(retail.length, 0);
    else assert.equal(manufacturerProduct(watch.ref)?.url, link?.url);
    for (const price of retail) assert.equal(price.url, link?.url);
  }
  const cartier = catalogWatch('Cartier', 'WSSA0029')!;
  assert.equal(
    new URL(manufacturerSource(watchItem(cartier, 'reference'))!.url).hostname,
    'www.cartier.com',
  );
  const tudor = catalogWatch('Tudor', 'M79030N-0001')!;
  assert.equal(manufacturerSource(watchItem(tudor, 'reference')), undefined);
  assert.equal(
    watchChartsListings('Q1368420'),
    'https://marketplace.watchcharts.com/listings/watch_model/6663',
  );
  assert.equal(watchChartsListings('Q1368431'), undefined);
});

test('the manual lookup accepts a maker and a reference without matching unrelated brands', () => {
  assert.equal(lookupReference('JLC 136 84 20')?.watch?.ref, 'Q1368420');
  assert.equal(lookupReference('Jaeger LeCoultre Q1368430')?.watch?.ref, 'Q1368430');
  assert.equal(lookupReference('Grand Seiko SBGD201')?.product?.ref, 'SBGD201J');
  assert.equal(lookupReference('Omega SBGD201'), undefined);
  assert.equal(lookupReference('Omega SBGA211'), undefined);
  assert.equal(lookupReference('SBGA211', 'Omega'), undefined);
  assert.equal(lookupReference('Rolex 126334-0003')?.watch, undefined);
  assert.equal(lookupReference('Rolex 126334-0003')?.product?.ref, 'M126334-0003');
});
