import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { extractTarget, findTargets } from '../src/extract';
import { readEvidence } from '../src/shared/reading';

const origin = 'https://www.chrono24.sg';
const filtered = '/tudor/ref-m79030n0001.htm';
const title = 'Tudor Black Bay Fifty-Eight';
function entry(id: number, price: string, name = title) {
  return (
    '<article class="listing-item wt-listing-item"><div class="listing-item-image">' +
    '<img alt="' +
    name +
    '" src="/' +
    id +
    '.jpg">' +
    '<img alt="Other view"><img alt="Case back"></div>' +
    '<a class="listing-item-link" href="/tudor/black-bay--id' +
    id +
    '.htm?show=1">' +
    name +
    '</a>' +
    '<div class="wt-listing-item-price">' +
    price +
    '</div>+ S$125 shipping</article>'
  );
}
function doc(html: string, path = filtered, heading = 'Tudor M79030N-0001') {
  return new JSDOM('<main><h1>' + heading + '</h1>' + html + '</main>', { url: origin + path }).window
    .document;
}
function inspect(page: Document, selector = 'img') {
  const e = extractTarget(page.querySelector(selector)!);
  assert.ok(e);
  return readEvidence(e, page.URL);
}
test('Chrono24 selects a single gallery card and distinguishes its reference filter', () => {
  const page = doc(entry(1, 'S$3,814') + entry(2, 'S$4,583'));
  const a = inspect(page);
  const b = inspect(page, 'article:nth-of-type(2) a');
  assert.equal(a.item.ref, 'M79030N-0001');
  assert.equal(a.fromFilter, true);
  assert.equal(a.item.confidence, 'suggestion');
  assert.equal(a.item.specs.Thickness, '11.9 mm');
  assert.equal(a.item.specs.Diameter, '39 mm');
  assert.equal(a.item.price?.amount, 3814);
  assert.equal(b.item.price?.amount, 4583);
  assert.equal(a.item.url, origin + '/tudor/black-bay--id1.htm');
  assert.equal(a.choices.length, 0);
  assert.equal(a.asking, undefined);
  assert.equal(findTargets(page).filter((x) => x.closest('article')).length, 2);
});
test('median excludes repeated IDs, hidden promos, accessories, other brands, variants and currencies', () => {
  const page = doc(
    [
      entry(1, 'S$3,814'),
      entry(2, 'S$4,583'),
      entry(3, 'S$4,400', title + ' 79030N'),
      entry(4, 'S$4,100', title + ' M79030N-0001'),
      entry(4, 'S$4,100'),
      entry(5, 'S$9,000', title + ' M79030B-0001'),
      entry(6, 'S$3,000', title + ' M79030N-0003'),
      entry(7, 'S$900', title + ' replacement strap only'),
      entry(8, 'S$2,300', 'Omega Seamaster'),
      entry(9, 'HK$32,000'),
      entry(10, 'Price on request'),
      entry(11, 'S$24 – S$26'),
      '<div hidden>' + entry(12, 'S$5,000') + '</div>',
      '<c24-sales-monitor-preview-app>' + entry(13, 'S$2,350') + '</c24-sales-monitor-preview-app>',
    ].join(''),
  );
  assert.deepEqual(inspect(page).asking, {
    count: 4,
    currency: 'SGD',
    median: 4250,
    low: 3814,
    high: 4583,
    url: origin + filtered,
  });
  const blue = inspect(page, 'article:nth-of-type(6) img');
  assert.equal(blue.item.ref, 'M79030B-0001');
  assert.equal(blue.asking, undefined);
  const other = inspect(page, 'article:nth-of-type(7) img');
  assert.notEqual(other.item.ref, 'M79030N-0001');
  assert.equal(extractTarget(page.querySelector('c24-sales-monitor-preview-app img')!), null);
});
test('ordinary searches and conflicting headers never inherit a reference or mix offers', () => {
  for (const p of [
    doc(entry(1, 'S$3,300'), '/search/index.htm'),
    doc(entry(1, 'S$3,300'), filtered, 'Tudor M79030B-0001'),
  ]) {
    const result = inspect(p);
    assert.ok(result.choices.length > 1);
    assert.equal(result.item.price?.amount, 3300);
    assert.equal(result.item.ref, undefined);
    assert.equal(result.asking, undefined);
  }
});
test('Chrono24 detail reads the seller reference and main price instead of model family or foreign estimate', () => {
  const p = doc(
    '<img class="listing-image-gallery-image" src="/1.jpg"><div class="wt-listing-detail-page-price">S$3,814</div>' +
      '<table class="watch-data-sheet"><tr><td>Brand</td><td>Tudor</td></tr><tr><td>Model</td><td>Black Bay Fifty-Eight</td></tr>' +
      '<tr><td>Reference number</td><td><a href="/tudor/ref-m79030n0001.htm">M79030N-0001</a></td></tr>' +
      '<tr><td>Year of production</td><td>2022</td></tr><tr><td>Condition</td><td><button>Very good</button>Extra notes</td></tr>' +
      '<tr><td>Price</td><td>US$3,000 (S$3,814)</td></tr></table>',
    '/tudor/black-bay-fifty-eight--id49288902.htm',
    title + ' Full set',
  );
  for (const sel of ['img', 'h1', '.wt-listing-detail-page-price']) {
    const r = inspect(p, sel);
    assert.equal(r.item.confidence, 'reference');
    assert.equal(r.item.ref, 'M79030N-0001');
    assert.equal(r.item.specs.Thickness, '11.9 mm');
    assert.equal(r.item.specs.Condition, 'Very good');
    assert.equal(r.item.specs.Year, '2022');
    assert.equal(r.item.price?.currency, 'SGD');
    assert.equal(r.item.price?.amount, 3814);
    assert.equal(r.fromFilter, undefined);
    assert.equal(r.otherListings, origin + filtered);
    assert.ok(r.quotes.some((quote) => quote.type === 'sale'));
  }
});
